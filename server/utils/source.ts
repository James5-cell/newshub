import process from "node:process"
import type { AllSourceID } from "@shared/types"
import type { SourceGetter, SourceOption } from "#/types"

type R = Partial<Record<AllSourceID, SourceGetter>>
export function defineSource(source: SourceGetter): SourceGetter
export function defineSource(source: R): R
export function defineSource(source: SourceGetter | R): SourceGetter | R {
  return source
}

export function defineRSSSource(url: string, option?: SourceOption): SourceGetter {
  return async (context) => {
    const data = await rss2json(url, context?.signal)
    if (!data?.items.length) throw new Error("Cannot fetch rss data")
    return data.items.map(item => ({
      title: item.title,
      url: item.link,
      id: item.id || item.link,
      pubDate: !option?.hiddenDate ? item.created : undefined,
    }))
  }
}

export function proxySource(proxyUrl: string, source: SourceGetter) {
  return process.env.CF_PAGES
    ? defineSource(async (context) => {
        const data = await myFetch(proxyUrl, { signal: context?.signal })
        return data.items
      })
    : source
}
