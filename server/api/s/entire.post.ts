import type { SourceID, SourceResponse } from "@shared/types"
import { createError, defineEventHandler, readBody, setHeader } from "h3"
import { FAILED_REFRESH_BACKOFF, MAX_REFRESH_SOURCES } from "@shared/refresh-policy"
import { getCacheTable } from "#/database/cache"
import { getSourceStatusTable } from "#/database/status"
import { getRefreshDefinitions } from "#/utils/refresh"

export default defineEventHandler(async (event): Promise<SourceResponse[]> => {
  const body = await readBody(event)
  if (!Array.isArray(body?.sources) || body.sources.length > MAX_REFRESH_SOURCES
    || body.sources.some((id: unknown) => typeof id !== "string" || !id || id.length > 120)) {
    throw createError({ statusCode: 400, message: "请提供有效的来源列表" })
  }
  if (!body.sources.length) return []
  const definitions = await getRefreshDefinitions(body.sources)
  const cacheTable = await getCacheTable()
  if (!cacheTable) throw createError({ statusCode: 503, message: "共享缓存暂时不可用" })
  const defIds = definitions.map(source => source.id)
  const intervals = new Map(definitions.map(source => [source.id, source.interval]))
  const statusTable = await getSourceStatusTable()
  const [caches, statuses] = await Promise.all([
    cacheTable.getEntire(defIds),
    statusTable ? statusTable.getMany(defIds) : Promise.resolve([]),
  ])
  const statusMap = new Map(statuses.map(s => [s.id, s]))
  const now = Date.now()
  const seen = new Set<string>()
  const responses: SourceResponse[] = []

  for (const cache of caches) {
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

  for (const def of definitions) {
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

  setHeader(event, "Cache-Control", "no-store")
  return responses
})
