import * as cheerio from "cheerio"
import { createError, defineEventHandler, readBody } from "h3"
import { assertAdmin } from "#/utils/admin-auth"
import { fetchFeed } from "#/utils/feed-fetch"
import { validateFeedURL } from "#/utils/feed-url"

interface DiscoveredFeed {
  title: string
  url: string
  type: string
  note?: string
}

const DIRECT_FEED_EXTENSIONS = [".xml", ".rss", ".atom", "/feed", "/rss"]
const ALTERNATE_FEED_TYPES = ["rss", "atom", "json", "xml"]

function normalizeDiscoverUrl(rawUrl: string): string {
  const withScheme = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`
  try {
    return validateFeedURL(withScheme)
  } catch {
    throw createError({ statusCode: 400, message: "Invalid public feed URL" })
  }
}

function isDirectFeedUrl(targetUrl: string): boolean {
  const cleanUrl = targetUrl.split("?")[0].split("#")[0]
  return DIRECT_FEED_EXTENSIONS.some(suffix => cleanUrl.endsWith(suffix))
}

function isDirectFeedBody(response: unknown): boolean {
  if (typeof response !== "string") return false
  const trimmed = response.trim()
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) return true
  const withoutProlog = trimmed.replace(/^\uFEFF?(?:\s*(?:<\?xml[\s\S]*?\?>|<!--[\s\S]*?-->))*\s*/i, "")
  return /^(?:<rss\b|<feed\b|<rdf:RDF\b)/i.test(withoutProlog)
}

function buildDirectFeedResponse(targetUrl: string, isRssHub: boolean, note?: string) {
  const title = isRssHub ? "RSSHub 訂閱源" : "直接訂閱源"
  const feed: DiscoveredFeed = {
    title,
    url: targetUrl,
    type: isRssHub ? "rsshub" : "direct",
  }
  if (note) feed.note = note
  return { title, feeds: [feed] }
}

function tryResolveUrl(href: string, baseUrl: string): string | null {
  try {
    return validateFeedURL(new URL(href, baseUrl).toString())
  } catch {
    return null
  }
}

function extractAlternateFeeds($: cheerio.CheerioAPI, targetUrl: string): DiscoveredFeed[] {
  const feeds: DiscoveredFeed[] = []
  $('link[rel="alternate"]').each((_, el) => {
    const type = $(el).attr("type") || ""
    const href = $(el).attr("href")
    if (!href || !ALTERNATE_FEED_TYPES.some(token => type.includes(token))) return
    const resolvedUrl = tryResolveUrl(href, targetUrl)
    if (!resolvedUrl) return
    feeds.push({
      title: $(el).attr("title") || type || "Feed",
      url: resolvedUrl,
      type,
    })
  })
  return feeds
}

function extractAnchorFeeds($: cheerio.CheerioAPI, targetUrl: string): DiscoveredFeed[] {
  const feeds: DiscoveredFeed[] = []
  $("a").each((_, el) => {
    const href = $(el).attr("href")
    const text = $(el).text() || ""
    const isFeedLink = Boolean(href) && (
      href!.endsWith("/feed")
      || href!.endsWith("/rss")
      || href!.endsWith(".xml")
      || href!.includes("rss")
      || text.toLowerCase().includes("rss")
    )
    if (!isFeedLink) return
    const resolvedUrl = tryResolveUrl(href!, targetUrl)
    if (!resolvedUrl) return
    feeds.push({
      title: text.trim() || "Feed Link",
      url: resolvedUrl,
      type: "anchor",
    })
  })
  return feeds
}

function extractFeedsFromHtml(html: string, targetUrl: string, fallbackHost: string) {
  const $ = cheerio.load(html)
  const alternateFeeds = extractAlternateFeeds($, targetUrl)
  const rawFeeds = alternateFeeds.length > 0 ? alternateFeeds : extractAnchorFeeds($, targetUrl)

  const seen = new Set<string>()
  const uniqueFeeds = rawFeeds.filter((feed) => {
    if (seen.has(feed.url)) return false
    seen.add(feed.url)
    return true
  })

  return {
    title: $("title").text().trim() || fallbackHost,
    feeds: uniqueFeeds,
  }
}

export default defineEventHandler(async (event) => {
  assertAdmin(event)

  const body = await readBody<{ url: string }>(event).catch(() => null)
  const rawUrl = body?.url?.trim()
  if (!rawUrl) {
    throw createError({ statusCode: 400, message: "url parameter is required" })
  }

  const targetUrl = normalizeDiscoverUrl(rawUrl)

  try {
    const parsedUrl = new URL(targetUrl)
    const isRssHub = parsedUrl.hostname.includes("rsshub")
    const directUrl = isDirectFeedUrl(targetUrl)

    let response: unknown
    try {
      response = await fetchFeed(targetUrl, undefined, 2 * 1024 * 1024)
    } catch (err: any) {
      logger.warn?.(`Admin feed discover failed for ${targetUrl}:`, err)
      if (isRssHub || directUrl) {
        const statusHint = err.statusCode ? `HTTP ${err.statusCode}` : "请求失败"
        const note = isRssHub
          ? `获取失败 (${statusHint})。rsshub.app 公共实例有严格的爬虫限制，建议在「提供商」中选择 RSSHub 后直接新增。`
          : `获取失败 (${statusHint})，但格式为订阅源，可直接新增。`
        return buildDirectFeedResponse(targetUrl, isRssHub, note)
      }
      throw createError({
        statusCode: err.statusCode || 502,
        message: "无法访问目标 URL，请确认地址可公开访问且内容未超出大小限制",
      })
    }

    if (isDirectFeedBody(response)) {
      return buildDirectFeedResponse(targetUrl, isRssHub)
    }

    const html = typeof response === "string" ? response : String(response)
    return extractFeedsFromHtml(html, targetUrl, parsedUrl.hostname)
  } catch (err: any) {
    logger.error(`Failed to discover feeds for url: ${targetUrl}`, err)
    throw createError({
      statusCode: err.statusCode || 500,
      message: err.message || `Failed to discover feeds: ${String(err)}`,
    })
  }
})
