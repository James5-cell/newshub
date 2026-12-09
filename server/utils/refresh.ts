import process from "node:process"
import type { NewsItem, SourceID, SourceResponse } from "@shared/types"
import { createError } from "h3"
import { sources } from "@shared/sources"
import { FAILED_REFRESH_BACKOFF, REFRESH_BATCH_SIZE, REFRESH_LEASE_MS, SOURCE_FETCH_TIMEOUT, getRefreshInterval } from "@shared/refresh-policy"
import { sanitizeHttpUrl } from "@shared/url"
import { randomUUID } from "uncrypto"
import { createRSSGetter } from "./rss-source"
import { getters } from "#/getters"
import type { CacheInfo, SourceGetter } from "#/types"
import { getRefreshControl } from "#/database/refresh-control"
import { getCacheTable } from "#/database/cache"
import { getCustomSourceTable, getOverrideTable } from "#/database/source-config"
import { type SourceStatus, type SourceStatusTable, getSourceStatusTable } from "#/database/status"
import { createBuzzingGetter } from "#/sources/buzzing"

export interface RefreshDefinition {
  id: string
  interval: number
  getter: SourceGetter
  realtime?: boolean
}

function loadStaticDefinitions(hidden: Set<string>, requested?: Set<string>): RefreshDefinition[] {
  const definitions: RefreshDefinition[] = []
  for (const [id, source] of Object.entries(sources)) {
    if (source.redirect || hidden.has(id) || (requested && !requested.has(id)) || !getters[id as SourceID]) continue
    definitions.push({
      id,
      interval: getRefreshInterval(source.interval, id),
      realtime: source.type === "realtime",
      getter: getters[id as SourceID],
    })
  }
  return definitions
}

async function loadCustomDefinitions(hidden: Set<string>, requested?: Set<string>): Promise<RefreshDefinition[]> {
  const customTable = await getCustomSourceTable()
  if (!customTable) throw createError({ statusCode: 503, message: "暂时无法检查自定义来源，请稍后重试" })
  const definitions: RefreshDefinition[] = []
  for (const source of await customTable.getActive()) {
    if (hidden.has(source.id) || (requested && !requested.has(source.id))) continue
    definitions.push({
      id: source.id,
      interval: getRefreshInterval(source.interval_ms),
      realtime: source.type === "realtime",
      getter: source.provider === "buzzing" ? createBuzzingGetter(source.subdomain || "") : createRSSGetter(source.feed_url),
    })
  }
  return definitions
}

export async function getRefreshDefinitions(ids?: string[]): Promise<RefreshDefinition[]> {
  const overrideTable = await getOverrideTable()
  if (!overrideTable) throw createError({ statusCode: 503, message: "暂时无法检查来源配置，请稍后重试" })
  const hidden = new Set(await overrideTable.getHidden())
  const requested = ids && new Set(ids.filter(id => !hidden.has(id)).map(id => sources[id as SourceID]?.redirect ?? id))
  const definitions = loadStaticDefinitions(hidden, requested)
  // Static-only requests do not need to load or migrate the custom source table.
  const needsCustom = !requested || [...requested].some(id => !definitions.some(source => source.id === id) && !sources[id as SourceID])
  if (needsCustom) {
    definitions.push(...await loadCustomDefinitions(hidden, requested))
  }
  return definitions
}

function buildCachedResponse(
  id: string,
  cache: CacheInfo,
  status: "cache" | "stale",
  nextRefreshAt: number,
): SourceResponse {
  return {
    id: id as SourceID,
    status,
    items: cache.items,
    updatedTime: cache.updated,
    nextRefreshAt,
  }
}

function checkFreshCache(
  id: string,
  cache: CacheInfo | undefined,
  interval: number,
  now: number,
  force?: boolean,
): SourceResponse | null {
  if (!force && cache && now < cache.updated + interval) {
    return buildCachedResponse(id, cache, "cache", cache.updated + interval)
  }
  return null
}

function checkFailureBackoff(
  id: string,
  cache: CacheInfo | undefined,
  status: SourceStatus | undefined,
  now: number,
  force?: boolean,
): SourceResponse | null {
  const retryAt = (status?.last_attempt_at ?? 0) + FAILED_REFRESH_BACKOFF
  if (!force && status?.status === "failed" && now < retryAt) {
    if (cache) return buildCachedResponse(id, cache, "stale", retryAt)
    throw createError({ statusCode: 503, message: "此来源暂时不可用，将稍后重试" })
  }
  return null
}

async function fetchSourceWithTimeout(id: string, getter: SourceGetter): Promise<NewsItem[]> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const controller = new AbortController()
  try {
    // Finish before the lease expires; late upstream responses cannot write
    // over a newer refresh after ownership passes to another instance.
    const rawItems = await Promise.race([
      getter({ signal: controller.signal }),
      new Promise<NewsItem[]>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort()
          reject(new Error("Source refresh timed out"))
        }, SOURCE_FETCH_TIMEOUT)
      }),
    ])
    const seen = new Set<string>()
    const items: NewsItem[] = []
    for (const item of rawItems) {
      const safeUrl = sanitizeHttpUrl(item.url)
      if (!safeUrl) continue
      const key = String(item.id || safeUrl)
      if (!key || seen.has(key)) continue
      seen.add(key)

      const safeMobileUrl = item.mobileUrl ? sanitizeHttpUrl(item.mobileUrl) || undefined : undefined
      let safeExtra = item.extra
      if (item.extra?.icon) {
        const iconUrl = typeof item.extra.icon === "string" ? item.extra.icon : item.extra.icon.url
        const sanitizedIcon = sanitizeHttpUrl(iconUrl)
        if (!sanitizedIcon) {
          const { icon: _ignored, ...rest } = item.extra
          safeExtra = Object.keys(rest).length ? rest : undefined
        } else if (typeof item.extra.icon === "string") {
          safeExtra = { ...item.extra, icon: sanitizedIcon }
        } else {
          safeExtra = { ...item.extra, icon: { ...item.extra.icon, url: sanitizedIcon } }
        }
      }

      items.push({
        ...item,
        id: item.id || key,
        url: safeUrl,
        ...(safeMobileUrl ? { mobileUrl: safeMobileUrl } : { mobileUrl: undefined }),
        ...(safeExtra !== item.extra ? { extra: safeExtra } : {}),
      })
      if (items.length >= 30) break
    }
    if (!items.length) throw new Error(`Scraped data is empty for source ${id}`)
    return items
  } finally {
    clearTimeout(timer)
    controller.abort()
  }
}

async function recordRefreshFailure(
  statusTable: SourceStatusTable,
  id: string,
  previousSuccessAt: number,
  error: unknown,
): Promise<number> {
  const attemptedAt = Date.now()
  await statusTable.set({
    id,
    last_attempt_at: attemptedAt,
    last_success_at: previousSuccessAt,
    status: "failed",
    error_message: error instanceof Error ? error.message : String(error),
  })
  logger.error(`Failed to refresh source ${id}:`, error)
  return attemptedAt
}

const inflightRefreshes = new Map<string, Promise<SourceResponse>>()

interface RefreshSourceOptions {
  force?: boolean
  definition?: RefreshDefinition
  beforeRefresh?: () => Promise<void>
  preloadedCache?: CacheInfo
  preloadedStatus?: SourceStatus
  skipPrecheck?: boolean
}

// Fast in-instance deduplication, backed by an atomic D1 lease across instances.
export async function refreshSource(id: string, options: RefreshSourceOptions = {}): Promise<SourceResponse> {
  const definition = options.definition ?? (await getRefreshDefinitions([id]))[0]
  if (!definition) throw createError({ statusCode: 404, message: "来源不存在或已停用" })
  const canonicalId = definition.id

  const cacheTable = await getCacheTable()
  if (!cacheTable) throw createError({ statusCode: 503, message: "共享缓存暂时不可用，请稍后重试" })
  const cache = options.skipPrecheck ? options.preloadedCache : await cacheTable.get(canonicalId)
  const now = Date.now()
  const freshHit = checkFreshCache(canonicalId, cache, definition.interval, now, options.force)
  if (freshHit) return freshHit

  const statusTable = await getSourceStatusTable()
  if (!statusTable) throw createError({ statusCode: 503, message: "更新状态暂时不可用，请稍后重试" })
  const currentStatus = options.skipPrecheck ? options.preloadedStatus : await statusTable.get(canonicalId)
  const backoffHit = checkFailureBackoff(canonicalId, cache, currentStatus, now, options.force)
  if (backoffHit) return backoffHit

  // Run caller-specific checks (such as per-IP rate limiting) before joining shared inflight work.
  if (options.beforeRefresh) await options.beforeRefresh()

  // Worker requests must not await another request's pending network I/O.
  if (process.env.CF_PAGES || "WebSocketPair" in globalThis || options.force) {
    return runSharedScrape(canonicalId, definition, cacheTable, statusTable, cache, options.force)
  }
  const inflight = inflightRefreshes.get(canonicalId)
  if (inflight) return inflight
  const promise = runSharedScrape(canonicalId, definition, cacheTable, statusTable, cache, options.force)
    .finally(() => inflightRefreshes.delete(canonicalId))
  inflightRefreshes.set(canonicalId, promise)
  return promise
}

async function runSharedScrape(
  id: string,
  definition: RefreshDefinition,
  cacheTable: NonNullable<Awaited<ReturnType<typeof getCacheTable>>>,
  statusTable: NonNullable<Awaited<ReturnType<typeof getSourceStatusTable>>>,
  initialCache: CacheInfo | undefined,
  force?: boolean,
): Promise<SourceResponse> {
  let cache = initialCache
  const control = await getRefreshControl()
  const token = randomUUID()
  const leaseNow = Date.now()
  if (!await control.acquire(id, token, leaseNow, REFRESH_LEASE_MS)) {
    if (cache) return buildCachedResponse(id, cache, "stale", leaseNow + REFRESH_LEASE_MS)
    throw createError({ statusCode: 503, message: "此来源正在更新，请稍后重试" })
  }
  try {
    // Another instance may have finished between our first cache read and lease.
    cache = await cacheTable.get(id)
    const postLeaseHit = checkFreshCache(id, cache, definition.interval, Date.now(), force)
    if (postLeaseHit) return postLeaseHit
    // Recheck failure cooldown after acquiring, for the same race on failures.
    const latestStatus = await statusTable.get(id)
    const postLeaseBackoff = checkFailureBackoff(id, cache, latestStatus, Date.now(), force)
    if (postLeaseBackoff) return postLeaseBackoff
    try {
      const items = await fetchSourceWithTimeout(id, definition.getter)
      const updatedTime = await cacheTable.set(id, items)
      await statusTable.set({ id, last_attempt_at: updatedTime, last_success_at: updatedTime, status: "success", error_message: "" })
      return { id: id as SourceID, status: "success", items, updatedTime, nextRefreshAt: updatedTime + definition.interval }
    } catch (error) {
      const attemptedAt = await recordRefreshFailure(statusTable, id, latestStatus?.last_success_at ?? 0, error)
      if (cache) return buildCachedResponse(id, cache, "stale", attemptedAt + FAILED_REFRESH_BACKOFF)
      throw createError({ statusCode: 502, message: "此来源更新失败，请稍后重试" })
    }
  } finally {
    await control.release(id, token).catch(err => logger.warn(`Failed to release refresh lease for ${id}:`, err))
  }
}

export async function refreshSourceBatch(ids: string[], preloadedDefinitions?: RefreshDefinition[]) {
  const definitions = preloadedDefinitions ?? await getRefreshDefinitions(ids)
  if (!definitions.length) throw createError({ statusCode: 404, message: "没有可更新的来源" })
  const cacheTable = await getCacheTable()
  if (!cacheTable) throw createError({ statusCode: 503, message: "共享缓存暂时不可用，请稍后重试" })
  const caches = new Map((await cacheTable.getEntire(definitions.map(source => source.id))).map(cache => [cache.id as string, cache]))
  const statusTable = await getSourceStatusTable()
  if (!statusTable) throw createError({ statusCode: 503, message: "更新状态暂时不可用，请稍后重试" })
  const statuses = new Map((await statusTable.getMany(definitions.map(source => source.id))).map(status => [status.id, status]))
  const now = Date.now()
  const nextRefreshAt = (source: RefreshDefinition) => Math.max(
    (caches.get(source.id)?.updated ?? 0) + source.interval,
    statuses.get(source.id)?.status === "failed" ? statuses.get(source.id)!.last_attempt_at + FAILED_REFRESH_BACKOFF : 0,
  )
  // Partition healthy vs failing due sources so chronically broken sources cannot starve healthy feeds.
  const due = definitions.filter(source => now >= nextRefreshAt(source))
  const healthyDue = due
    .filter(source => statuses.get(source.id)?.status !== "failed")
    .sort((a, b) => {
      const overdueRatioA = (now - (caches.get(a.id)?.updated ?? 0)) / a.interval
      const overdueRatioB = (now - (caches.get(b.id)?.updated ?? 0)) / b.interval
      return overdueRatioB - overdueRatioA
    })
  const failingDue = due
    .filter(source => statuses.get(source.id)?.status === "failed")
    .sort((a, b) => (statuses.get(a.id)?.last_attempt_at ?? 0) - (statuses.get(b.id)?.last_attempt_at ?? 0))

  const selected: RefreshDefinition[] = healthyDue.length > 0
    ? [
        ...healthyDue.slice(0, Math.max(REFRESH_BATCH_SIZE - (failingDue.length > 0 ? 1 : 0), 1)),
        ...failingDue.slice(0, 1),
      ].slice(0, REFRESH_BATCH_SIZE)
    : failingDue.slice(0, REFRESH_BATCH_SIZE)
  if (selected.length < REFRESH_BATCH_SIZE && healthyDue.length > selected.length) {
    const selectedIds = new Set(selected.map(s => s.id))
    for (const source of healthyDue) {
      if (selected.length >= REFRESH_BATCH_SIZE) break
      if (!selectedIds.has(source.id)) {
        selected.push(source)
        selectedIds.add(source.id)
      }
    }
  }
  const responses = new Map<string, SourceResponse>()
  for (const source of definitions) {
    const cache = caches.get(source.id)
    if (cache) {
      responses.set(source.id, {
        id: source.id as SourceID,
        status: now < cache.updated + source.interval ? "cache" : "stale",
        items: cache.items,
        updatedTime: cache.updated,
        nextRefreshAt: nextRefreshAt(source),
      })
    }
  }
  const errors: { id: string, message: string }[] = []
  // Bound both upstream concurrency and per-invocation work on Workers Free.
  await Promise.all(selected.map(async (source) => {
    try {
      const response = await refreshSource(source.id, {
        definition: source,
        preloadedCache: caches.get(source.id),
        preloadedStatus: statuses.get(source.id),
        skipPrecheck: true,
      })
      responses.set(source.id, response)
      if (response.status === "stale") errors.push({ id: source.id, message: "来源暂未更新，保留上次内容" })
    } catch (error) {
      errors.push({ id: source.id, message: error instanceof Error ? error.message : "更新失败" })
    }
  }))
  const data = [...responses.values()]
  return {
    data,
    errors,
    summary: {
      checked: definitions.length,
      refreshed: data.filter(response => response.status === "success").length,
      cached: data.filter(response => response.status === "cache").length,
      failed: errors.length,
      deferred: due.length - selected.length,
    },
  }
}

export async function refreshAllSources(options: { force?: boolean } = {}) {
  const definitions = await getRefreshDefinitions()
  const results: { id: string, success: boolean, error?: Error }[] = []
  // Trusted Node scheduler/cron/admin entry points; ordinary users use bounded batches.
  for (const definition of definitions) {
    try {
      const response = await refreshSource(definition.id, { ...options, definition })
      results.push({ id: definition.id, success: response.status !== "stale" })
    } catch (error) {
      results.push({ id: definition.id, success: false, error: error instanceof Error ? error : new Error(String(error)) })
    }
  }
  return results
}
