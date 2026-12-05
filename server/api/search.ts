import { createError, defineEventHandler, getQuery, setHeader } from "h3"
import { sources } from "@shared/sources"
import { typeSafeObjectEntries } from "@shared/type.util"
import { staticSourceMetadata } from "@shared/source-metadata"
import type { NewsItem } from "@shared/types"
import type { CustomSource, SourceOverride } from "#/database/source-config"
import { consumePublicLimit } from "#/utils/public-limit"
import { getCacheTable } from "#/database/cache"

interface SearchableSource {
  id: string
  name: string
  title: string
  column: string
  color: string
  priority_weight: number
  isDynamic: boolean
  aliases: string[]
  tags: string[]
}

async function loadCustomAndOverrides() {
  let customSources: CustomSource[] = []
  let overrides: SourceOverride[] = []

  try {
    const { getCustomSourceTable } = await import("#/database/source-config")
    const customTable = await getCustomSourceTable()
    if (customTable) customSources = await customTable.getActive()
  } catch (e) {
    logger.error("Search API: custom sources fetch failed", e)
  }

  try {
    const { getOverrideTable } = await import("#/database/source-config")
    const overrideTable = await getOverrideTable()
    if (overrideTable) overrides = await overrideTable.getAll()
  } catch (e) {
    logger.error("Search API: overrides fetch failed", e)
  }

  const overrideMap = new Map<string, SourceOverride>()
  overrides.forEach(o => overrideMap.set(o.source_id, o))
  return { customSources, overrideMap }
}

function parseCustomTags(raw?: string): string[] {
  if (!raw) return []
  try {
    return JSON.parse(raw)
  } catch {
    return []
  }
}

function buildSearchableSources(
  customSources: CustomSource[],
  overrideMap: Map<string, SourceOverride>,
): SearchableSource[] {
  const allSources: SearchableSource[] = []

  typeSafeObjectEntries(sources).forEach(([idStr, s]) => {
    const id = idStr as string
    const ov = overrideMap.get(id)
    if (ov?.is_hidden === 1 || ov?.is_deleted === 1) return
    const meta = staticSourceMetadata[id]
    allSources.push({
      id,
      name: s.name,
      title: ov?.badge_label || s.title || "",
      column: s.column || "world",
      color: s.color || "blue",
      priority_weight: ov?.priority_weight ?? 0,
      isDynamic: false,
      aliases: meta?.aliases || [s.name.toLowerCase()],
      tags: meta?.tags || [],
    })
  })

  customSources.forEach((s) => {
    const ov = overrideMap.get(s.id)
    if (ov?.is_hidden === 1 || ov?.is_deleted === 1) return
    allSources.push({
      id: s.id,
      name: s.name,
      title: s.badge_label || "",
      column: s.column_id || "world",
      color: s.color || "blue",
      priority_weight: s.priority_weight ?? 0,
      isDynamic: true,
      aliases: [s.name.toLowerCase(), s.id.toLowerCase()],
      tags: parseCustomTags(s.tags),
    })
  })

  return allSources
}

function scoreSourceMatch(src: SearchableSource, q: string) {
  const idLower = src.id.toLowerCase()
  const nameLower = src.name.toLowerCase()
  let matchStrength = 0
  let matchReason = ""

  if (idLower === q || nameLower === q) {
    matchStrength = 10
    matchReason = "exact_match"
  } else if (src.aliases.some(a => a.toLowerCase() === q)) {
    matchStrength = 8
    matchReason = "alias_exact_match"
  } else if (nameLower.includes(q) || idLower.includes(q)) {
    matchStrength = 5
    matchReason = "substring_match"
  } else if (src.aliases.some(a => a.toLowerCase().includes(q))) {
    matchStrength = 4
    matchReason = "alias_substring_match"
  } else if (src.tags.some(t => t.toLowerCase().includes(q))) {
    matchStrength = 2
    matchReason = "tag_match"
  }

  if (matchStrength === 0) return null
  return {
    id: src.id,
    name: src.name,
    title: src.title,
    column: src.column,
    color: src.color,
    score: matchStrength * 100 + src.priority_weight,
    matchReason,
  }
}

async function searchCachedArticles(allSources: SearchableSource[], q: string) {
  const contentMatches: any[] = []
  let scannedCaches = 0

  try {
    const cache = await getCacheTable()
    if (!cache) throw new Error("Cache database unavailable")
    const db = useDatabase()
    const rows = (await db.prepare("SELECT id, data, updated FROM cache").all()) as any
    const cacheRows = (rows?.results ?? rows ?? []) as any[]
    scannedCaches = cacheRows.length

    const activeSourcesMap = new Map(allSources.map(s => [s.id, s]))
    const now = Date.now()

    cacheRows.forEach((row: any) => {
      const src = activeSourcesMap.get(row.id)
      if (!src) return
      let items: NewsItem[] = []
      try {
        items = JSON.parse(row.data)
      } catch {}

      const hoursAge = (now - row.updated) / (1000 * 3600)
      const freshnessPenalty = hoursAge / 6

      items.forEach((item) => {
        const titleLower = item.title.toLowerCase()
        const matchStrength = titleLower.startsWith(q) ? 5 : titleLower.includes(q) ? 3 : 0
        if (matchStrength === 0) return
        contentMatches.push({
          id: item.id,
          title: item.title,
          url: item.url,
          mobileUrl: item.mobileUrl,
          pubDate: item.pubDate,
          sourceId: src.id,
          sourceName: src.name,
          sourceColor: src.color,
          score: matchStrength * 10 + src.priority_weight * 0.5 - freshnessPenalty,
          matchReason: matchStrength === 5 ? "title_prefix_match" : "title_substring_match",
        })
      })
    })
  } catch (e) {
    logger.error("Search API: content search failed", e)
  }

  contentMatches.sort((a, b) => b.score - a.score)
  return { contentMatches, scannedCaches }
}

function determineIntent(hasSourceIntent: boolean, contentCount: number): "source" | "content" | "mixed" {
  if (hasSourceIntent && contentCount === 0) return "source"
  if (!hasSourceIntent && contentCount > 0) return "content"
  return "mixed"
}

export default defineEventHandler(async (event) => {
  const queryParams = getQuery(event)
  const q = (queryParams.q as string || "").trim().toLowerCase()

  if (q.length > 200) throw createError({ statusCode: 400, message: "Search query is too long" })

  if (!q) {
    return {
      intent: "mixed",
      sources: [],
      items: [],
      debug: { query: q, scannedCaches: 0, matchingArticlesCount: 0 },
    }
  }

  const quota = await consumePublicLimit(event, "search", 30)
  if (!quota.allowed) {
    setHeader(event, "Retry-After", Math.max(1, Math.ceil((quota.resetAt - Date.now()) / 1000)))
    throw createError({ statusCode: 429, message: "Search requests are too frequent" })
  }

  const { customSources, overrideMap } = await loadCustomAndOverrides()
  const allSources = buildSearchableSources(customSources, overrideMap)

  const sourceMatches = allSources
    .map(src => scoreSourceMatch(src, q))
    .filter((m): m is NonNullable<typeof m> => m !== null)
    .sort((a, b) => b.score - a.score)

  const { contentMatches, scannedCaches } = await searchCachedArticles(allSources, q)

  return {
    intent: determineIntent(sourceMatches.length > 0, contentMatches.length),
    sources: sourceMatches.slice(0, 10),
    items: contentMatches.slice(0, 20),
    debug: {
      query: q,
      scannedCaches,
      matchingArticlesCount: contentMatches.length,
    },
  }
})
