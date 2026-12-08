import type { NewsItem } from "@shared/types"

export default defineSource(async (context) => {
  const url = "https://zeli.app/zh/digest/latest.md"
  const markdown: string = await myFetch(url, {
    signal: context?.signal,
    responseType: "text",
  })
  if (typeof markdown !== "string" || !markdown.trim()) {
    throw new TypeError("Invalid Zeli digest response")
  }

  const sections = markdown.split(/(?:^|\r?\n)(?=## \d+\.\s)/).filter(section => /^## \d+\.\s/.test(section))
  const items: NewsItem[] = []

  for (const section of sections) {
    const lines = section.trim().split(/\r?\n/)
    const title = lines[0]?.replace(/^## \d+\.\s+/, "").trim() ?? ""
    if (!title) continue

    const metaIdx = lines.findIndex(line => line.startsWith("▲"))
    const meta = metaIdx >= 0 ? lines[metaIdx] : ""
    const points = meta.match(/▲\s*(\d+)/)?.[1]
    const comments = meta.match(/💬\s*(\d+)/)?.[1]
    const summaryUrl = meta.match(/\[summary\]\((https?:\/\/[^\s)]+)\)/)?.[1]
    const hnUrl = meta.match(/\[HN\]\((https?:\/\/[^\s)]+)\)/)?.[1]
    const originalUrl = meta.match(/\[original\]\((https?:\/\/[^\s)]+)\)/)?.[1]

    const targetUrl = summaryUrl || hnUrl || originalUrl
    if (!targetUrl) continue

    const id = summaryUrl?.match(/\/story\/(\d+)/)?.[1]
      ?? hnUrl?.match(/[?&]id=(\d+)/)?.[1]
      ?? targetUrl

    const summary = metaIdx >= 0
      ? lines.slice(metaIdx + 1).join(" ").replace(/\s+/g, " ").trim()
      : ""

    const info = points
      ? (comments ? `${points} 分 · ${comments} 评` : `${points} 分`)
      : undefined
    const extra: NonNullable<NewsItem["extra"]> = {}
    if (info) extra.info = info
    if (summary) extra.hover = summary

    items.push({
      id,
      title,
      url: targetUrl,
      ...(Object.keys(extra).length ? { extra } : {}),
    })
  }

  return items
})
