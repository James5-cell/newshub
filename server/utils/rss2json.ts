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

export async function rss2json(url: string): Promise<RSSInfo | undefined> {
  if (!/^https?:\/\/[^\s$.?#].\S*/i.test(url)) return

  const data = await fetchFeed(url)
  return parseRSS(data)
}

function extractFeedLink(linkField: any): any {
  if (Array.isArray(linkField)) {
    return linkField.find((link: any) => !link.rel || link.rel === "alternate")?.href ?? ""
  }
  return linkField?.href ?? linkField
}

function extractChannelMeta(channel: any): RSSInfo & { category: any } {
  const image = channel.image
    ? channel.image.url
    : channel["itunes:image"]
      ? channel["itunes:image"].href
      : ""

  return {
    title: channel.title ?? "",
    description: channel.description ?? "",
    link: channel.link?.href ? channel.link.href : channel.link,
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
    media.thumbnail = val["media:content"]
    obj.enclosures.push(val["media:content"])
  }
  if (val["media:group"]) {
    const group = val["media:group"]
    if (group["media:title"]) obj.title = group["media:title"]
    if (group["media:description"]) obj.description = group["media:description"]
    if (group["media:thumbnail"]) obj.enclosures.push(group["media:thumbnail"].url)
    if (group["media:content"]) obj.enclosures.push(group["media:content"])
  }
  obj.media = media
}

function parseRSSItem(val: any) {
  const obj: Record<string, any> = {
    id: typeof val.guid === "string" ? val.guid : val.guid?.$text ?? val.id,
    title: val.title?.$text ? val.title.$text : val.title,
    description: val.summary?.$text ? val.summary.$text : val.description,
    link: extractFeedLink(val.link),
    author: val.author?.name ? val.author.name : val["dc:creator"],
    created: val.pubDate ?? val.published ?? val.created ?? val.updated,
    category: val.category || [],
    content: val.content?.$text ? val.content.$text : val["content:encoded"],
    enclosures: val.enclosure ? (Array.isArray(val.enclosure) ? val.enclosure : [val.enclosure]) : [],
  }

  applyMediaAndPodcastFields(val, obj)
  return obj
}

export function parseRSS(data: string): RSSInfo {
  if (data.length > 512 * 1024) throw new Error("RSS feed exceeds size limit")
  if (/<!DOCTYPE|<!ENTITY/i.test(data)) throw new Error("RSS document declarations are not supported")

  const xml = new XMLParser({
    attributeNamePrefix: "",
    textNodeName: "$text",
    ignoreAttributes: false,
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
