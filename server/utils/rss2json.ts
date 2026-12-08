import { XMLParser } from "fast-xml-parser"
import type { RSSInfo } from "../types"
import { fetchFeed } from "./feed-fetch"

const PODCAST_EXTENSION_FIELDS = [
  "content:encoded",
  "podcast:transcript",
  "itunes:summary",
  "itunes:author",
  "itunes:explicit",
  "itunes:duration",
  "itunes:season",
  "itunes:episode",
  "itunes:episodeType",
  "itunes:image",
] as const

export async function rss2json(url: string, signal?: AbortSignal): Promise<RSSInfo | undefined> {
  if (!/^https?:\/\/[^\s$.?#].\S*/i.test(url)) return

  const data = await fetchFeed(url, signal)
  return parseRSS(data)
}

function textOf(val: unknown): string {
  if (typeof val === "string") return val
  if (val && typeof val === "object" && typeof (val as any).$text === "string") {
    return (val as any).$text
  }
  return ""
}

function extractFeedLink(linkField: any): string {
  if (Array.isArray(linkField)) {
    const preferred = linkField.find((link: any) => typeof link === "string" || !link?.rel || link.rel === "alternate")
    return extractFeedLink(preferred)
  }
  if (typeof linkField === "string") return linkField
  return textOf(linkField?.href ?? linkField)
}

function extractChannelMeta(channel: any): RSSInfo & { category: any } {
  const image = channel.image
    ? channel.image.url
    : channel["itunes:image"]
      ? channel["itunes:image"].href
      : ""

  return {
    title: textOf(channel.title),
    description: textOf(channel.description),
    link: extractFeedLink(channel.link),
    image,
    category: channel.category || [],
    updatedTime: channel.lastBuildDate ?? channel.updated,
    items: [],
  }
}

function applyMediaAndPodcastFields(val: any, obj: Record<string, any>) {
  for (const field of PODCAST_EXTENSION_FIELDS) {
    if (val[field]) obj[field.replace(":", "_")] = val[field]
  }

  const media: Record<string, any> = {}
  if (val["media:thumbnail"]) {
    media.thumbnail = val["media:thumbnail"]
    obj.enclosures.push(val["media:thumbnail"])
  }
  if (val["media:content"]) {
    media.content = val["media:content"]
    obj.enclosures.push(val["media:content"])
  }
  if (val["media:group"]) {
    const group = val["media:group"]
    if (group["media:title"]) obj.title = textOf(group["media:title"]) || obj.title
    if (group["media:description"]) obj.description = textOf(group["media:description"]) || obj.description
    if (group["media:thumbnail"]) {
      const thumbs = Array.isArray(group["media:thumbnail"]) ? group["media:thumbnail"] : [group["media:thumbnail"]]
      for (const thumb of thumbs) {
        if (thumb?.url) obj.enclosures.push(thumb.url)
      }
    }
    if (group["media:content"]) obj.enclosures.push(group["media:content"])
  }
  obj.media = media
}

function parseRSSItem(val: any) {
  const obj: Record<string, any> = {
    id: textOf(val.guid) || textOf(val.id) || undefined,
    title: textOf(val.title),
    description: textOf(val.summary) || textOf(val.description),
    link: extractFeedLink(val.link),
    author: val.author?.name ? textOf(val.author.name) : textOf(val["dc:creator"]) || undefined,
    created: val.pubDate || val.published || val.created || val.updated,
    category: val.category || [],
    content: textOf(val.content) || textOf(val["content:encoded"]),
    enclosures: val.enclosure ? (Array.isArray(val.enclosure) ? val.enclosure : [val.enclosure]) : [],
  }

  applyMediaAndPodcastFields(val, obj)
  return obj
}

export function parseRSS(data: string): RSSInfo {
  if (data.length > 512 * 1024) throw new Error("RSS feed exceeds size limit")
  const withoutCdata = data.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "")
  if (/<!DOCTYPE|<!ENTITY/i.test(withoutCdata)) throw new Error("RSS document declarations are not supported")

  const xml = new XMLParser({
    attributeNamePrefix: "",
    textNodeName: "$text",
    ignoreAttributes: false,
    parseTagValue: false,
  })

  const result = xml.parse(data)
  let channel = result.rss?.channel ?? result.feed
  if (Array.isArray(channel)) channel = channel[0]
  if (!channel) throw new Error("Response is not an RSS or Atom feed")

  const rss = extractChannelMeta(channel)
  let items = channel.item || channel.entry || []
  if (items && !Array.isArray(items)) items = [items]

  for (let i = 0; i < Math.min(items.length, 100); i++) {
    rss.items.push(parseRSSItem(items[i]) as any)
  }

  return rss
}
