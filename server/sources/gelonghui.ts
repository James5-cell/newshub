import type { NewsItem } from "@shared/types"

interface GelonghuiLiveItem {
  id: number
  title?: string
  content?: string
  contentPrefix?: string
  createTimestamp: number
  route?: string
  level?: number
}

interface GelonghuiLiveRes {
  statusCode: number
  result?: GelonghuiLiveItem[]
}

const live = defineSource(async (context) => {
  const apiUrl = "https://www.gelonghui.com/api/live-channels/all/lives/v4?category=all&limit=30"
  const res: GelonghuiLiveRes = await myFetch(apiUrl, { signal: context?.signal })
  if (!Array.isArray(res?.result)) {
    throw new TypeError(`Invalid Gelonghui live response: statusCode=${res?.statusCode ?? "unknown"}`)
  }

  const items: NewsItem[] = []
  for (const item of res.result) {
    const rawTitle = item.title?.trim() ?? ""
    const rawContent = item.content?.trim() ?? ""
    const strippedBody = item.contentPrefix && rawContent.startsWith(item.contentPrefix)
      ? rawContent.slice(item.contentPrefix.length).trim() || rawContent
      : rawContent
    const title = rawTitle || strippedBody
    if (!item.id || !title) continue

    const url = item.route || `https://www.gelonghui.com/live/${item.id}`
    const pubDate = Number.isFinite(item.createTimestamp) && item.createTimestamp > 0
      ? item.createTimestamp * 1000
      : undefined
    const extra: NonNullable<NewsItem["extra"]> = {}
    if (rawTitle && strippedBody && strippedBody !== rawTitle) {
      extra.hover = strippedBody
    }
    if (item.level && item.level > 0) {
      extra.info = "✰"
    }

    items.push({
      id: item.id,
      title,
      url,
      pubDate,
      ...(Object.keys(extra).length ? { extra } : {}),
    })
  }

  return items
})

export default defineSource({
  "gelonghui": live,
  "gelonghui-live": live,
})
