import { afterEach, describe, expect, it, vi } from "vitest"
import { relativeTime } from "@shared/utils"
import { MIN_SOURCE_INTERVAL, getRefreshInterval } from "@shared/refresh-policy"
import { sanitizeHttpUrl } from "@shared/url"
import { parseRSS } from "#/utils/rss2json"
import { parseRelativeDate, tranformToUTC } from "#/utils/date"
import { validateFeedURL } from "#/utils/feed-url"
import jin10 from "#/sources/jin10"
import wallstreetcn from "#/sources/wallstreetcn"
import gelonghui from "#/sources/gelonghui"
import zeli from "#/sources/zeli"
import { createRSSGetter } from "#/utils/rss-source"

const { fetch } = vi.hoisted(() => ({ fetch: vi.fn() }))
vi.mock("#/utils/fetch", () => ({ myFetch: fetch }))
vi.mock("#/utils/feed-fetch", () => ({ fetchFeed: fetch }))
vi.mock("#/getters", () => ({ getters: {} }))
afterEach(() => {
  fetch.mockReset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe("realtime data correctness", () => {
  it("converts Jin10's Shanghai wall clock to an absolute instant", () => {
    expect(tranformToUTC("2026-10-03 11:13:18", "YYYY-MM-DD HH:mm:ss", "Asia/Shanghai"))
      .toBe(Date.parse("2026-10-03T03:13:18Z"))
  })
  it("does not describe a future timestamp as fresh news", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-10-03T03:20:00Z"))
    expect(relativeTime("2026-10-03T11:13:18Z")).toBe("时间待校准")
    expect(relativeTime("2026-10-03T03:13:18Z")).toBe("6分钟前")
  })
  it("preserves RSS string GUIDs and Atom original publication times", () => {
    const rss = parseRSS("<rss><channel><item><guid>native-1</guid><title>News</title><link>https://example.com/1</link><pubDate>Fri, 02 Oct 2026 12:00:00 GMT</pubDate></item></channel></rss>")
    expect((rss.items[0] as any).id).toBe("native-1")
    const atom = parseRSS("<feed><entry><id>native-2</id><title>News</title><published>2026-10-02T12:00:00Z</published><updated>2026-10-02T15:00:00Z</updated><link rel=\"self\" href=\"https://example.com/feed\"/><link rel=\"alternate\" href=\"https://example.com/2\"/></entry></feed>")
    expect(atom.items[0].created).toBe("2026-10-02T12:00:00Z")
    expect(atom.items[0].link).toBe("https://example.com/2")
  })
  it("fetches a JSON feed once even when the URL has no json extension", async () => {
    fetch.mockResolvedValue(JSON.stringify({ items: [{ id: "1", title: "News", url: "https://example.com/1" }] }))
    expect(await createRSSGetter("https://example.com/feed")()).toHaveLength(1)
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it("preserves the full Jin10 message and native ID", async () => {
    fetch.mockResolvedValue(`var newest = ${JSON.stringify([{ id: "flash-1", time: "2026-10-03 11:13:18", data: { content: "【政策消息】正文不能只放在鼠标悬停提示中" }, channel: [], important: 1 }])};`)
    const items = await jin10()
    expect(items[0].title).toBe("【政策消息】正文不能只放在鼠标悬停提示中")
    expect(items[0].id).toBe("flash-1")
    expect(items[0].pubDate).toBe(Date.parse("2026-10-03T03:13:18Z"))
  })
  it("accelerates only selected high frequency sources", () => {
    expect(getRefreshInterval(600_000, "jin10")).toBe(120_000)
    expect(getRefreshInterval(600_000, "gelonghui-live")).toBe(120_000)
    expect(getRefreshInterval(600_000, "daily-rss")).toBe(600_000)
    expect(getRefreshInterval(60_000)).toBe(MIN_SOURCE_INTERVAL)
  })
  it("fetches WallstreetCN live, news, and hot feeds from api-one-wscn.awtmt.com", async () => {
    const controller = new AbortController()
    fetch.mockResolvedValueOnce({
      data: {
        items: [{
          id: 3212366,
          title: "",
          content_text: "美国国家情报总监克莱顿：需要尽快转向后量子加密。",
          content_short: "",
          display_time: 1796761230,
          uri: "https://wallstreetcn.com/livenews/3212366",
        }],
      },
    })
    const liveItems = await wallstreetcn["wallstreetcn-quick"]!({ signal: controller.signal })
    expect(fetch).toHaveBeenCalledWith(
      "https://api-one-wscn.awtmt.com/apiv1/content/lives?channel=global-channel&limit=30",
      { signal: controller.signal },
    )
    expect(liveItems).toEqual([{
      id: 3212366,
      title: "美国国家情报总监克莱顿：需要尽快转向后量子加密。",
      extra: { date: 1796761230 * 1000 },
      url: "https://wallstreetcn.com/livenews/3212366",
    }])

    fetch.mockResolvedValueOnce({
      data: {
        items: [
          {
            resource_type: "ad",
            resource: { id: 1, title: "ad", content_text: "", content_short: "", display_time: 1, uri: "https://example.com/ad" },
          },
          {
            resource_type: "article",
            resource: {
              id: 3787636,
              title: "法国总理绕过议会表决强推社保预算",
              content_text: "",
              content_short: "short",
              display_time: 1796756395,
              uri: "https://wallstreetcn.com/articles/3787636",
            },
          },
        ],
      },
    })
    const newsItems = await wallstreetcn["wallstreetcn-news"]!({ signal: controller.signal })
    expect(fetch).toHaveBeenCalledWith(
      "https://api-one-wscn.awtmt.com/apiv1/content/information-flow?channel=global-channel&accept=article&limit=30",
      { signal: controller.signal },
    )
    expect(newsItems).toEqual([{
      id: 3787636,
      title: "法国总理绕过议会表决强推社保预算",
      extra: { date: 1796756395 * 1000 },
      url: "https://wallstreetcn.com/articles/3787636",
    }])

    fetch.mockResolvedValueOnce({
      data: {
        day_items: [{
          id: 3787552,
          title: "热门文章标题",
          content_text: "",
          content_short: "",
          display_time: 1796690891,
          uri: "https://wallstreetcn.com/articles/3787552",
        }],
      },
    })
    const hotItems = await wallstreetcn["wallstreetcn-hot"]!({ signal: controller.signal })
    expect(fetch).toHaveBeenCalledWith(
      "https://api-one-wscn.awtmt.com/apiv1/content/articles/hot?period=all",
      { signal: controller.signal },
    )
    expect(hotItems).toEqual([{
      id: 3787552,
      title: "热门文章标题",
      url: "https://wallstreetcn.com/articles/3787552",
    }])
    for (const [calledUrl] of fetch.mock.calls) {
      expect(calledUrl).not.toContain("api-one.wallstcn.com")
    }
  })
  it("fetches Gelonghui live flashes including titleless entries from official API", async () => {
    const controller = new AbortController()
    fetch.mockResolvedValue({
      statusCode: 200,
      result: [
        {
          id: 2800785,
          title: "",
          contentPrefix: "格隆汇12月9日｜",
          content: "格隆汇12月9日｜据Politico：美国参议员沃伦预计芯片相关措施将被纳入国防法案。",
          createTimestamp: 1796761291,
          route: "https://www.gelonghui.com/live/2800785",
          level: 0,
        },
        {
          id: 2800782,
          title: "AOC放弃角逐总统",
          contentPrefix: "格隆汇12月9日｜",
          content: "格隆汇12月9日｜据Axios报道，AOC宣布竞选参议员。",
          createTimestamp: 1796760873,
          level: 1,
        },
      ],
    })
    const items = await gelonghui["gelonghui-live"]!({ signal: controller.signal })
    expect(fetch).toHaveBeenCalledWith(
      "https://www.gelonghui.com/api/live-channels/all/lives/v4?category=all&limit=30",
      { signal: controller.signal },
    )
    expect(items).toEqual([
      {
        id: 2800785,
        title: "据Politico：美国参议员沃伦预计芯片相关措施将被纳入国防法案。",
        url: "https://www.gelonghui.com/live/2800785",
        pubDate: 1796761291 * 1000,
      },
      {
        id: 2800782,
        title: "AOC放弃角逐总统",
        url: "https://www.gelonghui.com/live/2800782",
        pubDate: 1796760873 * 1000,
        extra: {
          hover: "据Axios报道，AOC宣布竞选参议员。",
          info: "✰",
        },
      },
    ])
  })
  it("parses Zeli Chinese HN digest markdown and guards invalid responses", async () => {
    const controller = new AbortController()
    fetch.mockResolvedValueOnce(`# Hacker News · Past 24 Hours

> 51 stories from the past 24 hours, ranked by points · language: zh

## 1. Linux 内核漏洞：普通用户可劫持 TCP 端口

▲ 747 · 💬 167 · [original](https://www.openwall.com/lists/oss-security/2026/12/07/3) · [HN](https://news.ycombinator.com/item?id=50800677) · [summary](https://zeli.app/zh/story/50800677)

漏洞自 4.11 起存在，
需升级内核缓解。

## 2. Ask HN: 有哪些值得推荐的本地工具？

▲ 120 · 💬 45 · [HN](https://news.ycombinator.com/item?id=50809999) · [summary](https://zeli.app/zh/story/50809999)

社区整理了一批离线开发工具。
`)

    const items = await zeli({ signal: controller.signal })
    expect(fetch).toHaveBeenCalledWith(
      "https://zeli.app/zh/digest/latest.md",
      { signal: controller.signal, responseType: "text" },
    )
    expect(items).toEqual([
      {
        id: "50800677",
        title: "Linux 内核漏洞：普通用户可劫持 TCP 端口",
        url: "https://zeli.app/zh/story/50800677",
        extra: {
          info: "747 分 · 167 评",
          hover: "漏洞自 4.11 起存在， 需升级内核缓解。",
        },
      },
      {
        id: "50809999",
        title: "Ask HN: 有哪些值得推荐的本地工具？",
        url: "https://zeli.app/zh/story/50809999",
        extra: {
          info: "120 分 · 45 评",
          hover: "社区整理了一批离线开发工具。",
        },
      },
    ])

    fetch.mockResolvedValueOnce("   ")
    await expect(zeli({ signal: controller.signal })).rejects.toThrow(TypeError)
  })
  it("sanitizes unsafe URLs and blocks trailing-dot/CGNAT SSRF hosts", () => {
    expect(sanitizeHttpUrl("https://example.com/a")).toBe("https://example.com/a")
    expect(sanitizeHttpUrl("javascript:alert(1)")).toBe("")
    expect(sanitizeHttpUrl("data:text/html,hi")).toBe("")
    expect(() => validateFeedURL("http://localhost./feed.xml")).toThrow()
    expect(() => validateFeedURL("http://100.100.100.200/latest/meta-data")).toThrow()
    expect(() => validateFeedURL("http://metadata.google.internal/computeMetadata/v1/")).toThrow()
    expect(() => validateFeedURL("http://redis/")).toThrow()
    expect(validateFeedURL("https://example.com/feed.xml")).toBe("https://example.com/feed.xml")
  })
  it("preserves numeric RSS guid/title as strings, maps media:content, and ignores doctypes inside CDATA", () => {
    const rss = parseRSS("<rss><channel><item><guid>123456</guid><title>2026</title><description><![CDATA[<!DOCTYPE html>example]]></description><link type=\"text/html\">https://example.com/1</link><media:content url=\"https://example.com/v.mp4\"/></item></channel></rss>")
    expect((rss.items[0] as any).id).toBe("123456")
    expect(rss.items[0].title).toBe("2026")
    expect(rss.items[0].link).toBe("https://example.com/1")
    expect((rss.items[0] as any).media.content).toBeDefined()
    expect((rss.items[0] as any).media.thumbnail).toBeUndefined()
  })
  it("handles out-of-order relative date tokens and tomorrow/pm strings without crashing", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-10-03T12:00:00Z"))
    expect(() => parseRelativeDate("10秒1分前", "Asia/Shanghai")).not.toThrow()
    const tmrEn = parseRelativeDate("tomorrow 20:00", "UTC")
    const tmrZh = parseRelativeDate("明天 20:00", "UTC")
    expect(tmrEn instanceof Date).toBe(true)
    expect((tmrEn as Date).getTime()).toBe((tmrZh as Date).getTime())
    const pmCompact = parseRelativeDate("today 8:00pm")
    const pmSpaced = parseRelativeDate("today 8:00 pm")
    expect((pmCompact as Date).getTime()).toBe((pmSpaced as Date).getTime())
  })
})
