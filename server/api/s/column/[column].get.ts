import type { SourceID, SourceResponse } from "@shared/types"
import { createError, defineEventHandler, getRequestURL, getRouterParam, setHeader } from "h3"
import { FAILED_REFRESH_BACKOFF, getRefreshInterval } from "@shared/refresh-policy"
import { sources } from "@shared/sources"
import { typeSafeObjectEntries } from "@shared/type.util"
import { getCacheTable } from "#/database/cache"
import { type CustomSource, type SourceOverride, getCustomSourceTable, getOverrideTable } from "#/database/source-config"
import { getSourceStatusTable } from "#/database/status"

const PUBLIC_COLUMNS = new Set(["news", "hottest", "realtime", "more"])

async function resolveColumnSourceDefs(column: string) {
  let customSources: CustomSource[] = []
  let overrides: SourceOverride[] = []
  let degraded = false

  try {
    const customTable = await getCustomSourceTable()
    if (customTable) customSources = await customTable.getActive()
    else degraded = true
  } catch (err) {
    degraded = true
    logger.error("Column API: custom sources fetch failed", err)
  }

  try {
    const overrideTable = await getOverrideTable()
    if (overrideTable) overrides = await overrideTable.getAll()
    else degraded = true
  } catch (err) {
    degraded = true
    logger.error("Column API: overrides fetch failed", err)
  }

  const overrideMap = new Map(overrides.map(o => [o.source_id, o]))
  const items: Array<{ id: string, interval: number, weight: number, name: string }> = []

  typeSafeObjectEntries(sources).forEach(([idStr, s]) => {
    if (s.redirect) return
    const id = idStr as string
    const ov = overrideMap.get(id)
    if (ov?.is_hidden === 1 || ov?.is_deleted === 1) return

    const defaultIsNews = ["world", "china", "tech", "finance"].includes(s.column || "world")
    const hasOverride = ov && ov.is_mainstream_media !== undefined && ov.is_mainstream_media !== -1
    const isNews = hasOverride ? ov.is_mainstream_media === 1 : defaultIsNews

    const matches = column === "more"
      || (column === "hottest" && s.type === "hottest")
      || (column === "realtime" && s.type === "realtime")
      || (column === "news" && !s.type && isNews)

    if (matches) {
      items.push({
        id,
        interval: getRefreshInterval(s.interval, id),
        weight: ov?.priority_weight ?? 0,
        name: s.name,
      })
    }
  })

  customSources.forEach((s) => {
    const ov = overrideMap.get(s.id)
    if (ov?.is_hidden === 1 || ov?.is_deleted === 1) return
    const matches = column === "more"
      || (column === "hottest" && s.type === "hottest")
      || (column === "realtime" && s.type === "realtime")
      || (column === "news" && !s.type && s.is_mainstream_media === 1)
    if (matches) {
      items.push({
        id: s.id,
        interval: getRefreshInterval(s.interval_ms),
        weight: s.priority_weight ?? 0,
        name: s.name,
      })
    }
  })

  items.sort((a, b) => {
    if (b.weight !== a.weight) return b.weight - a.weight
    const cmp = a.name.localeCompare(b.name)
    return cmp !== 0 ? cmp : a.id.localeCompare(b.id)
  })

  return { defs: items, degraded }
}

export default defineEventHandler(async (event): Promise<SourceResponse[]> => {
  const column = getRouterParam(event, "column") || ""
  if (!PUBLIC_COLUMNS.has(column)) {
    throw createError({ statusCode: 400, message: "无效的栏目 ID" })
  }

  const edgeCache = (globalThis as any).caches?.default as {
    match: (req: string) => Promise<Response | undefined>
    put: (req: string, res: Response) => Promise<void>
  } | undefined
  const cacheUrl = edgeCache ? new URL(`/api/s/column/${column}`, getRequestURL(event).origin).toString() : undefined
  if (edgeCache && cacheUrl) {
    const cached = await edgeCache.match(cacheUrl).catch(() => undefined)
    if (cached) {
      setHeader(event, "Cache-Control", "public, max-age=10, s-maxage=20, stale-while-revalidate=40")
      return await cached.json() as SourceResponse[]
    }
  }

  const { defs, degraded } = await resolveColumnSourceDefs(column)
  const cacheTable = await getCacheTable()
  if (!cacheTable) throw createError({ statusCode: 503, message: "共享缓存暂时不可用" })

  const defIds = defs.map(d => d.id)
  const intervals = new Map(defs.map(d => [d.id, d.interval]))
  const statusTable = await getSourceStatusTable()
  const [cachesList, statuses] = await Promise.all([
    cacheTable.getEntire(defIds),
    statusTable ? statusTable.getMany(defIds) : Promise.resolve([]),
  ])

  const statusMap = new Map(statuses.map(s => [s.id, s]))
  const now = Date.now()
  const seen = new Set<string>()
  const responses: SourceResponse[] = []

  for (const cache of cachesList) {
    seen.add(cache.id)
    const interval = intervals.get(cache.id)!
    const statusRow = statusMap.get(cache.id)
    const retryAt = statusRow?.status === "failed" ? statusRow.last_attempt_at + FAILED_REFRESH_BACKOFF : 0
    const nextRefreshAt = Math.max(cache.updated + interval, retryAt)
    responses.push({
      status: now < cache.updated + interval ? "cache" : "stale",
      id: cache.id as SourceID,
      items: cache.items,
      updatedTime: cache.updated,
      nextRefreshAt,
    })
  }

  for (const def of defs) {
    if (seen.has(def.id)) continue
    const statusRow = statusMap.get(def.id)
    const retryAt = statusRow?.status === "failed" ? statusRow.last_attempt_at + FAILED_REFRESH_BACKOFF : 0
    if (retryAt > now) {
      responses.push({
        status: "stale",
        id: def.id as SourceID,
        items: [],
        updatedTime: 0,
        nextRefreshAt: retryAt,
      })
    }
  }

  const cacheControl = degraded
    ? "no-store"
    : "public, max-age=10, s-maxage=20, stale-while-revalidate=40"
  setHeader(event, "Cache-Control", cacheControl)

  if (edgeCache && cacheUrl && !degraded) {
    const res = new Response(JSON.stringify(responses), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": cacheControl,
      },
    })
    event.waitUntil?.(edgeCache.put(cacheUrl, res).catch(() => {}))
  }

  return responses
})
