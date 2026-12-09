import * as cheerio from "cheerio"
import type { NewsItem } from "@shared/types"

export default defineSource(async (context) => {
  const response: any = await myFetch("https://www.ithome.com/list/", { signal: context?.signal })
  const $ = cheerio.load(response)
  const $main = $("#list > div.fl > ul > li")
  const news: NewsItem[] = []
  $main.each((_, el) => {
    const $el = $(el)
    const $a = $el.find("a.t")
    const url = $a.attr("href")
    const title = $a.text()
    const date = $(el).find("i").text()
    if (url && title && date) {
      const isAd = url?.includes("lapin") || ["神券", "优惠", "补贴", "京东"].find(k => title.includes(k))
      if (!isAd) {
        const parsed = parseRelativeDate(date, "Asia/Shanghai")
        const pubDate = parsed instanceof Date ? parsed.valueOf() : undefined
        news.push({
          url,
          title,
          id: url,
          pubDate,
        })
      }
    }
  })
  return news.sort((m, n) => Number(n.pubDate ?? 0) - Number(m.pubDate ?? 0))
})
