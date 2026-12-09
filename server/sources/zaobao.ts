import { Buffer } from "node:buffer"
import * as cheerio from "cheerio"
import iconv from "iconv-lite"
import type { NewsItem } from "@shared/types"

export default defineSource(async (context) => {
  const response: ArrayBuffer = await myFetch("https://www.zaochenbao.com/realtime/", {
    signal: context?.signal,
    responseType: "arrayBuffer",
  })
  const base = "https://www.zaochenbao.com"
  const utf8String = iconv.decode(Buffer.from(response), "gb2312")
  const $ = cheerio.load(utf8String)
  const $main = $("div.list-block>a.item")
  const news: NewsItem[] = []
  $main.each((_, el) => {
    const a = $(el)
    const url = a.attr("href")
    const title = a.find(".eps")?.text()
    const date = a.find(".pdt10")?.text().replace(/-\s/g, " ")
    if (url && title && date) {
      const parsed = parseRelativeDate(date, "Asia/Shanghai")
      const pubDate = parsed instanceof Date ? parsed.valueOf() : undefined
      news.push({
        url: base + url,
        title,
        id: url,
        pubDate,
      })
    }
  })
  return news.sort((m, n) => Number(n.pubDate ?? 0) - Number(m.pubDate ?? 0))
})
