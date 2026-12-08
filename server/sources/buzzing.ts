import type { NewsItem } from "@shared/types"
import { fetchFeed } from "#/utils/feed-fetch"

/**
 * 動態 Buzzing 爬蟲工廠函數
 * 接收 subdomain 參數，向 https://{subdomain}.buzzing.cc/feed.json 抓取資料
 * 回傳符合 NewsNow 格式的 NewsItem[]
 *
 * 注意：此函數不使用 defineSource()，因為動態源沒有對應的靜態 SourceID。
 * 由 /api/s 在 runtime 根據 DB 記錄動態調用。
 */
export function createBuzzingGetter(subdomain: string) {
  return async (context?: { signal?: AbortSignal }): Promise<NewsItem[]> => {
    const cleanSubdomain = subdomain.trim().toLowerCase()
    if (!/^[a-z0-9-]+$/.test(cleanSubdomain)) {
      throw new Error(`Invalid buzzing subdomain: ${subdomain}`)
    }
    const url = `https://${cleanSubdomain}.buzzing.cc/feed.json`
    const raw = await fetchFeed(url, context?.signal)
    const data: {
      title?: string
      items: {
        id?: string
        url: string
        title: string
        date_published?: string
        _original_published?: string
      }[]
    } = JSON.parse(raw)

    if (!data?.items?.length) {
      throw new Error(`Cannot fetch buzzing data for subdomain: ${cleanSubdomain}`)
    }

    return data.items.slice(0, 30).map(item => ({
      id: item.id || item.url,
      title: item.title,
      url: item.url,
      pubDate: item._original_published || item.date_published,
    }))
  }
}

export default {}
