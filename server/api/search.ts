import { createError, defineEventHandler, getQuery, getRequestURL, setHeader } from "h3"
import { sources } from "@shared/sources"
import { typeSafeObjectEntries } from "@shared/type.util"
import { staticSourceMetadata } from "@shared/source-metadata"
import { sanitizeHttpUrl } from "@shared/url"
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
  let degraded = false

  try {
    const { getCustomSourceTable } = await import("#/database/source-config")
    const customTable = await getCustomSourceTable()
    if (customTable) customSources = await customTable.getActive()
    else degraded = true
  } catch (e) {
    degraded = true
    logger.error("Search API: custom sources fetch failed", e)
  }

  try {
    const { getOverrideTable } = await import("#/database/source-config")
    const overrideTable = await getOverrideTable()
    if (overrideTable) overrides = await overrideTable.getAll()
    else degraded = true
  } catch (e) {
    degraded = true
    logger.error("Search API: overrides fetch failed", e)
  }

  const overrideMap = new Map<string, SourceOverride>()
  overrides.forEach(o => overrideMap.set(o.source_id, o))
  return { customSources, overrideMap, degraded }
}

function parseCustomTags(raw?: string): string[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.filter((t): t is string => typeof t === "string").map(t => t.trim()).filter(Boolean)
      : []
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
    if (s.redirect) return
    const id = idStr as string
    const ov = overrideMap.get(id)
    if (ov?.is_hidden === 1 || ov?.is_deleted === 1) return
    const meta = staticSourceMetadata[id]
    const overrideTags = parseCustomTags(ov?.tags)
    const tags = Array.from(new Set([...(meta?.tags || []), ...overrideTags]))
    allSources.push({
      id,
      name: s.name,
      title: ov?.badge_label || s.title || "",
      column: s.column || "world",
      color: s.color || "blue",
      priority_weight: ov?.priority_weight ?? 0,
      isDynamic: false,
      aliases: meta?.aliases || [s.name.toLowerCase()],
      tags,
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

export function scoreSourceMatch(src: SearchableSource, q: string) {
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

function escapeSqlLike(input: string): string {
  return input.replace(/[\\%_]/g, ch => `\\${ch}`)
}

async function searchCachedArticles(allSources: SearchableSource[], q: string) {
  const rawMatches: Array<{
    id: string | number
    title: string
    rawUrl: string
    rawMobileUrl?: string
    pubDate?: string | number
    sourceId: string
    sourceName: string
    sourceColor: string
    score: number
    matchReason: string
  }> = []
  let scannedCaches = 0

  try {
    const cache = await getCacheTable()
    if (!cache) throw new Error("Cache database unavailable")
    const db = useDatabase()
    const activeIds = allSources.map(s => s.id)
    if (!activeIds.length) return { contentMatches: [], scannedCaches: 0, contentError: false }

    const likePattern = `%${escapeSqlLike(q)}%`
    const cacheRows: any[] = []
    for (let offset = 0; offset < activeIds.length; offset += 75) {
      const batch = activeIds.slice(offset, offset + 75)
      const rows = (await db.prepare(
        `SELECT id, data, updated FROM cache WHERE id IN (${batch.map(() => "?").join(",")}) AND lower(data) LIKE ? ESCAPE '\\'`,
      ).all(...batch, likePattern)) as any
      cacheRows.push(...((rows?.results ?? rows ?? []) as any[]))
    }
    scannedCaches = cacheRows.length

    const activeSourcesMap = new Map(allSources.map(s => [s.id, s]))
    const now = Date.now()

    cacheRows.forEach((row: any) => {
      const src = activeSourcesMap.get(row.id)
      if (!src) return
      let items: NewsItem[] = []
      try {
        const parsed = JSON.parse(row.data)
        items = Array.isArray(parsed) ? parsed : []
      } catch (e) {
        logger.warn?.(`Search API: corrupt cache row for ${row.id}`, e)
      }

      const hoursAge = (now - row.updated) / (1000 * 3600)
      const freshnessPenalty = hoursAge / 6

      items.forEach((item) => {
        if (typeof item?.title !== "string") return
        const titleLower = item.title.toLowerCase()
        const matchStrength = titleLower.startsWith(q) ? 5 : titleLower.includes(q) ? 3 : 0
        if (matchStrength === 0) return
        if (typeof item.url !== "string" || !item.url) return
        rawMatches.push({
          id: item.id,
          title: item.title,
          rawUrl: item.url,
          rawMobileUrl: item.mobileUrl,
          pubDate: item.pubDate ?? (typeof item.extra?.date === "string" || typeof item.extra?.date === "number" ? item.extra.date : undefined),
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
    return { contentMatches: [], scannedCaches, contentError: true }
  }

  rawMatches.sort((a, b) => b.score - a.score)
  const contentMatches: any[] = []
  for (const m of rawMatches) {
    if (contentMatches.length >= 20) break
    const safeUrl = sanitizeHttpUrl(m.rawUrl)
    if (!safeUrl) continue
    const safeMobileUrl = m.rawMobileUrl ? sanitizeHttpUrl(m.rawMobileUrl) || undefined : undefined
    contentMatches.push({
      id: m.id,
      title: m.title,
      url: safeUrl,
      mobileUrl: safeMobileUrl,
      pubDate: m.pubDate,
      sourceId: m.sourceId,
      sourceName: m.sourceName,
      sourceColor: m.sourceColor,
      score: m.score,
      matchReason: m.matchReason,
    })
  }
  return { contentMatches, scannedCaches, contentError: false }
}

export function determineIntent(hasSourceIntent: boolean, contentCount: number): "source" | "content" | "mixed" {
  if (hasSourceIntent && contentCount === 0) return "source"
  if (!hasSourceIntent && contentCount > 0) return "content"
  return "mixed"
}

export default defineEventHandler(async (event) => {
  const queryParams = getQuery(event)
  const rawQ = Array.isArray(queryParams.q) ? queryParams.q[0] : queryParams.q
  const q = (typeof rawQ === "string" ? rawQ : "").trim().toLowerCase()

  if (q.length > 200) throw createError({ statusCode: 400, message: "Search query is too long" })

  if (!q) {
    return {
      intent: "mixed",
      sources: [],
      items: [],
    }
  }

  const edgeCache = (globalThis as any).caches?.default as {
    match: (req: string) => Promise<Response | undefined>
    put: (req: string, res: Response) => Promise<void>
  } | undefined
  const canonicalCacheUrl = edgeCache
    ? new URL(`/api/search?q=${encodeURIComponent(q)}`, getRequestURL(event).origin).toString()
    : undefined
  if (edgeCache && canonicalCacheUrl) {
    const cached = await edgeCache.match(canonicalCacheUrl).catch(() => undefined)
    if (cached) {
      setHeader(event, "Cache-Control", "public, max-age=15, s-maxage=60, stale-while-revalidate=120")
      return await cached.json()
    }
  }

  const quota = await consumePublicLimit(event, "search", 30)
  if (!quota.allowed) {
    setHeader(event, "Retry-After", Math.max(1, Math.ceil((quota.resetAt - Date.now()) / 1000)))
    throw createError({ statusCode: 429, message: "Search requests are too frequent" })
  }

  const { customSources, overrideMap, degraded } = await loadCustomAndOverrides()
  const allSources = buildSearchableSources(customSources, overrideMap)

  const sourceMatches = allSources
    .map(src => scoreSourceMatch(src, q))
    .filter((m): m is NonNullable<typeof m> => m !== null)
    .sort((a, b) => b.score - a.score)

  const { contentMatches, contentError } = await searchCachedArticles(allSources, q)
  if (contentError && sourceMatches.length === 0) {
    throw createError({ statusCode: 503, message: "Search service temporarily unavailable" })
  }

  const cacheable = !contentError && !degraded
  const cacheControl = cacheable
    ? "public, max-age=15, s-maxage=60, stale-while-revalidate=120"
    : "no-store"
  setHeader(event, "Cache-Control", cacheControl)

  const payload = {
    intent: determineIntent(sourceMatches.length > 0, contentMatches.length),
    sources: sourceMatches.slice(0, 10),
    items: contentMatches.slice(0, 20),
    ...(contentError ? { contentError: true } : {}),
  }

  if (edgeCache && canonicalCacheUrl && cacheable) {
    const cacheRes = new Response(JSON.stringify(payload), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": cacheControl,
      },
    })
    event.waitUntil?.(edgeCache.put(canonicalCacheUrl, cacheRes).catch(() => {}))
  }

  return payload
})
