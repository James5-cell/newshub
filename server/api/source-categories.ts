import { defineEventHandler, setHeader } from "h3"
import { sources } from "@shared/sources"
import { typeSafeObjectEntries } from "@shared/type.util"
import type { CustomSource, SourceOverride } from "#/database/source-config"

interface BucketItem {
  id: string
  weight: number
  name: string
}

interface CategoryBuckets {
  more: BucketItem[]
  news: BucketItem[]
  hottest: BucketItem[]
  realtime: BucketItem[]
}

async function loadCategoryDbData() {
  let customSources: CustomSource[] = []
  let overrides: SourceOverride[] = []
  let degraded = false

  try {
    const { getCustomSourceTable } = await import("#/database/source-config")
    const customTable = await getCustomSourceTable()
    if (customTable) customSources = await customTable.getActive()
    else degraded = true
  } catch (err) {
    degraded = true
    logger.error("Category API: custom sources fetch failed", err)
  }

  try {
    const { getOverrideTable } = await import("#/database/source-config")
    const overrideTable = await getOverrideTable()
    if (overrideTable) overrides = await overrideTable.getAll()
    else degraded = true
  } catch (err) {
    degraded = true
    logger.error("Category API: overrides fetch failed", err)
  }

  const overrideMap = new Map<string, SourceOverride>()
  overrides.forEach(o => overrideMap.set(o.source_id, o))
  return { customSources, overrideMap, degraded }
}

function assignSourceToBucket(
  buckets: CategoryBuckets,
  item: BucketItem,
  type: string | undefined,
  isNews: boolean,
) {
  if (type === "hottest") {
    buckets.hottest.push(item)
  } else if (type === "realtime") {
    buckets.realtime.push(item)
  } else if (isNews) {
    buckets.news.push(item)
  }
}

function addStaticSourcesToBuckets(
  buckets: CategoryBuckets,
  meta: Record<string, any>,
  overrideMap: Map<string, SourceOverride>,
) {
  typeSafeObjectEntries(sources).forEach(([idStr, s]) => {
    const id = idStr as string
    const ov = overrideMap.get(id)
    if (ov?.is_hidden === 1 || ov?.is_deleted === 1) return

    const item: BucketItem = { id, weight: ov?.priority_weight ?? 0, name: s.name }
    if (!s.redirect) buckets.more.push(item)

    meta[id] = {
      id,
      name: s.name,
      color: s.color || "blue",
      home: s.home || "",
      title: ov?.badge_label || s.title,
      type: s.type,
      column_id: s.column,
      isDynamic: false,
    }

    // Keep alias metadata for saved layouts, but do not show duplicate cards.
    if (s.redirect) return

    const defaultIsNews = ["world", "china", "tech", "finance"].includes(s.column || "world")
    const hasMainstreamOverride = ov && ov.is_mainstream_media !== undefined && ov.is_mainstream_media !== -1
    const isNews = hasMainstreamOverride ? ov.is_mainstream_media === 1 : defaultIsNews
    assignSourceToBucket(buckets, item, s.type, isNews)
  })
}

function addCustomSourcesToBuckets(
  buckets: CategoryBuckets,
  meta: Record<string, any>,
  customSources: CustomSource[],
  overrideMap: Map<string, SourceOverride>,
) {
  customSources.forEach((s) => {
    const ov = overrideMap.get(s.id)
    if (ov?.is_hidden === 1 || ov?.is_deleted === 1) return

    const item: BucketItem = { id: s.id, weight: s.priority_weight ?? 0, name: s.name }
    buckets.more.push(item)

    meta[s.id] = {
      id: s.id,
      name: s.name,
      color: s.color || "blue",
      home: s.home_url || (s.provider === "buzzing" ? `https://${s.subdomain}.buzzing.cc` : ""),
      title: s.badge_label || undefined,
      type: s.type,
      column_id: s.column_id,
      subdomain: s.subdomain,
      provider: s.provider || "buzzing",
      isDynamic: true,
    }

    assignSourceToBucket(buckets, item, s.type, s.is_mainstream_media === 1)
  })
}

function sortBucket(bucket: BucketItem[]) {
  return bucket
    .sort((a, b) => {
      if (b.weight !== a.weight) return b.weight - a.weight
      if (a.name && b.name) {
        const nameCmp = a.name.localeCompare(b.name)
        if (nameCmp !== 0) return nameCmp
      }
      return a.id.localeCompare(b.id)
    })
    .map(x => x.id)
}

export default defineEventHandler(async (event) => {
  const { customSources, overrideMap, degraded } = await loadCategoryDbData()

  const buckets: CategoryBuckets = { more: [], news: [], hottest: [], realtime: [] }
  const meta: Record<string, any> = {}

  addStaticSourcesToBuckets(buckets, meta, overrideMap)
  addCustomSourcesToBuckets(buckets, meta, customSources, overrideMap)

  const categories = {
    more: sortBucket(buckets.more),
    news: sortBucket(buckets.news),
    hottest: sortBucket(buckets.hottest),
    realtime: sortBucket(buckets.realtime),
  }

  // Never cache degraded responses at the edge when overrides/custom sources could not be read.
  setHeader(
    event,
    "Cache-Control",
    degraded ? "no-store" : "public, max-age=0, s-maxage=30, stale-while-revalidate=60",
  )

  return {
    categories,
    metadata: meta,
  }
})
