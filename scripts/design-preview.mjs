import assert from "node:assert/strict"
import { mkdir } from "node:fs/promises"
import { resolve } from "node:path"
import process from "node:process"
import { chromium } from "playwright"

const baseURL = process.env.DESIGN_URL ?? "http://127.0.0.1:4317"
const output = resolve(process.argv[2] ?? ".cache/design-preview")
const only = new Set(process.argv.slice(3))
const selectedViewports = new Set(process.env.DESIGN_VIEWPORTS?.split(",").filter(Boolean))
await mkdir(output, { recursive: true })

const names = {
  solidot: ["Solidot", "科技资讯"],
  sspai: ["少数派", "数字生活"],
  hackernews: ["Hacker News", "科技与创业"],
}
const ids = Object.keys(names)
const titles = [
  "研究团队发布可复现的开放数据集，让更多人参与气候模型的验证",
  "How small teams can make their documentation easier to search",
  "从浏览器缓存到离线体验，理解现代 Web 应用如何处理网络中断",
  "新一代低功耗传感器完成野外测试",
  "开发者工具月报，十项值得关注的开源更新",
  "从现象到数据，科学家重新分析了一次罕见的天文观测",
  "A practical guide to testing responsive interfaces with long content",
  "把设计决策写进代码，团队怎样维护可复用的组件",
  "本周值得收藏的无障碍测试资源",
  "读者来信，关于信息过载与阅读习惯的几个问题",
]
const now = Date.now()
const metadata = Object.fromEntries(ids.map(id => [id, {
  id,
  name: names[id][0],
  title: names[id][1],
  color: "neutral",
  home: "https://example.com/",
  isDynamic: false,
}]))
const categories = Object.fromEntries(["news", "hottest", "realtime", "more"].map(key => [key, ids]))
const feeds = ids.map((id, i) => ({
  id,
  status: "cache",
  updatedTime: now - 180000,
  nextRefreshAt: now + 3600000,
  items: titles.map((_, j) => ({
    id: `${id}-${j}`,
    title: titles[(i * 2 + j) % titles.length],
    pubDate: now - (j + 1) * 300000,
    url: `https://example.com/${id}/${j}`,
  })),
}))
const searchItems = feeds.flatMap(feed => feed.items.slice(0, 2).map(item => ({
  ...item,
  sourceId: feed.id,
  sourceName: names[feed.id][0],
  sourceColor: "neutral",
})))
const adminSources = [
  { id: "preview-solidot", name: "Solidot", column_id: "tech", home_url: "https://www.solidot.org/", feed_url: "https://www.solidot.org/index.rss", tags: '["开源","工程实践"]', priority_weight: 8 },
  { id: "preview-hackernews", name: "Hacker News", column_id: "tech", home_url: "https://news.ycombinator.com/", feed_url: "https://news.ycombinator.com/rss", is_mainstream_media: 1 },
  { id: "preview-nature", name: "Nature", column_id: "world", home_url: "https://www.nature.com/", feed_url: "https://www.nature.com/nature.rss" },
  { id: "preview-sspai", name: "少数派", column_id: "china", home_url: "https://sspai.com/", feed_url: "https://sspai.com/feed", tags: '["数字生活"]' },
].map(source => ({ provider: "rss", type: "", color: "neutral", is_active: 1, interval_ms: 300000, ...source }))
const adminStatuses = adminSources.map((source, index) => ({
  id: source.id,
  status: source.name === "Nature" ? "failed" : "success",
  last_success_at: now - (source.name === "Nature" ? 86400000 : (index + 1) * 180000),
  error_message: source.name === "Nature" ? "连接超时" : "",
}))
const api = {
  "/api/enable-login": { enable: true },
  "/api/me": { id: "design-fixture", name: "Preview Editor" },
  "/api/me/sync": { success: true },
  "/api/admin/check": { isAdmin: true },
  "/api/admin/sources": adminSources,
  "/api/status": { status: "success", data: adminStatuses },
  "/api/admin/source-overrides": [],
  "/api/source-categories": { categories, metadata },
  "/api/source-overrides": [],
  "/api/custom-sources": [],
  "/api/s/entire": feeds,
  "/api/search": { intent: "news", sources: [], items: searchItems },
  "/api/refresh": { status: "success", data: feeds, summary: { checked: 3, refreshed: 0, cached: 3, failed: 0, deferred: 0 }, errors: [], rateLimit: { count: 1, limit: 3, resetAt: now + 60000 } },
}

const scenes = [
  ["news", "/c/news", async page => page.getByRole("link", { name: titles[0] }).first().waitFor()],
  ["menu", "/c/news", async page => {
    await page.locator("header button[aria-expanded]").click()
    await page.locator("#dropdown-menu").waitFor()
  }],
  ["search", "/c/news", async page => {
    await page.getByRole("button", { name: "搜索新闻和来源" }).click()
    await page.locator("[cmdk-input]").fill("浏览器")
    await page.locator("[cmdk-item].news-result").first().waitFor()
  }],
  ["toast", "/c/news", async page => {
    await page.getByRole("button", { name: "刷新当前板块" }).filter({ visible: true }).click()
    await page.getByText("已是最新", { exact: false }).waitFor()
  }],
  ["focus", "/c/focus", async page => page.getByText("还没有关注的来源").waitFor()],
  ["admin", "/admin", async page => page.getByRole("button", { name: "编辑Nature", exact: true }).waitFor()],
  ["admin-loading", "/admin", async page => page.getByText("正在加载动态来源…", { exact: true }).waitFor()],
  ["admin-static-loading", "/admin", async page => page.getByText("正在加载静态来源…", { exact: true }).waitFor()],
  ["admin-form", "/admin", async page => page.getByRole("button", { name: "编辑Nature", exact: true }).waitFor()],
  ["about", "/about", async page => page.getByRole("heading", { name: "关于 NewsHub" }).waitFor()],
  ["selah", "/selah", async page => page.locator("main h1").waitFor()],
  ["selah-guide", "/selah/guide", async page => page.locator("main h1").waitFor()],
  ["selah-extensions", "/selah/extensions", async page => page.locator("main h1").waitFor()],
  ["not-found", "/design-preview-missing", async page => page.getByRole("heading", { name: "页面不存在" }).waitFor()],
]

const viewports = [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "mobile", width: 390, height: 844, touch: true },
  { name: "320", width: 320, height: 740, touch: true, newsOnly: true },
  { name: "767", width: 767, height: 850, newsOnly: true },
  { name: "768", width: 768, height: 850, newsOnly: true },
  { name: "1023", width: 1023, height: 850, newsOnly: true },
  { name: "1024", width: 1024, height: 850, newsOnly: true },
  { name: "landscape", width: 844, height: 390, touch: true, newsOnly: true },
]

async function checkAdminEditor(page) {
  const dialog = page.getByRole("dialog", { name: "Nature" })
  const editor = page.getByRole("button", { name: "编辑Nature", exact: true })
  const input = dialog.getByRole("textbox", { name: "RSS 地址" })
  await dialog.waitFor()
  assert.ok(await input.evaluate(element => document.activeElement === element))
  await page.keyboard.press("Control+k")
  assert.equal(await page.getByRole("dialog").count(), 1)
  await dialog.getByRole("button", { name: "测试连接" }).click()
  await dialog.getByText("无法读取订阅。请检查地址。", { exact: true }).waitFor()

  await dialog.getByRole("button", { name: "删除来源" }).click()
  await dialog.getByRole("button", { name: "确认删除" }).waitFor()
  assert.equal(await page.getByRole("dialog").count(), 1)
  await dialog.getByRole("button", { name: "取消删除" }).click()
  await page.keyboard.press("Escape")
  await dialog.waitFor({ state: "hidden" })
  assert.ok(await editor.evaluate(element => document.activeElement === element))

  await page.keyboard.press("Enter")
  await dialog.waitFor()
  await input.fill("https://www.nature.com/new-feed.rss")
  await page.keyboard.press("Escape")
  await dialog.getByRole("alert").getByText("放弃未保存的修改？").waitFor()
  assert.equal(await page.getByRole("dialog").count(), 1)
  await dialog.getByRole("button", { name: "继续编辑" }).click()
  assert.equal(await input.inputValue(), "https://www.nature.com/new-feed.rss")
  await dialog.getByRole("button", { name: "取消", exact: true }).click()
  await dialog.getByRole("button", { name: "放弃修改" }).click()
  await dialog.waitFor({ state: "hidden" })
  assert.ok(await editor.evaluate(element => document.activeElement === element))

  const checkbox = page.getByRole("checkbox", { name: "选择V2EX", exact: true })
  const staticRow = page.getByRole("button", { name: "编辑V2EX", exact: true })
  await checkbox.check()
  assert.equal(await staticRow.getAttribute("aria-expanded"), "false")
  await staticRow.click()
  assert.equal(await staticRow.getAttribute("aria-expanded"), "true")
  assert.equal(await page.getByRole("dialog").count(), 0)
}

const browser = await chromium.launch(process.env.DESIGN_CHROMIUM ? { executablePath: process.env.DESIGN_CHROMIUM } : { channel: "chrome" })
async function captureViewport({ name, width, height, touch, newsOnly }) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: !!touch,
    hasTouch: !!touch,
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
    serviceWorkers: "block",
  })
  await context.addInitScript(() => localStorage.setItem("newshub-mascot-hidden", "true"))
  let releaseSources
  let sourcesGate
  let releasedEndpoint
  await context.route("**/*", async route => {
    const url = new URL(route.request().url())
    if (url.origin !== new URL(baseURL).origin) return route.abort()
    if (!url.pathname.startsWith("/api/")) return route.continue()
    if (url.pathname === releasedEndpoint) await sourcesGate
    if (url.pathname === "/api/admin/discover") {
      assert.equal(route.request().postDataJSON().url, adminSources[2].feed_url)
      return route.fulfill({ json: { feeds: [{ url: adminSources[2].feed_url, type: "direct", note: "连接超时" }] } })
    }
    const data = api[url.pathname]
      ?? (url.pathname.startsWith("/api/s/column/") ? feeds : undefined)
      ?? (url.pathname === "/api/s" ? feeds.find(feed => feed.id === url.searchParams.get("id")) : undefined)
    return route.fulfill({ json: data ?? {} })
  })
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    const errors = []
    page.on("pageerror", error => errors.push(error.message))
    for (const [scene, path, waitForReady] of scenes) {
      if (newsOnly && !["news", "search", "menu"].includes(scene) && !only.has(scene)) continue
      if (only.size && !only.has(scene)) continue
      if (scene === "admin-loading" || scene === "admin-static-loading") {
        releasedEndpoint = scene === "admin-loading" ? "/api/admin/sources" : "/api/admin/source-overrides"
        sourcesGate = new Promise(resolve => { releaseSources = resolve })
      }
      await page.goto(new URL(path, baseURL).href, { waitUntil: "domcontentloaded" })
      await waitForReady(page)
      await page.evaluate(() => document.fonts.ready)
      if (scene === "admin-form") {
        const row = page.getByRole("button", { name: "编辑Nature", exact: true })
        const { width, height } = await row.boundingBox()
        const options = { position: { x: width - 5, y: height / 2 } }
        if (touch) await row.tap(options)
        else await row.click(options)
        await page.getByRole("dialog", { name: "Nature" }).waitFor()
      }
      // Hide development-tool toggles in captures made against the Vite server.
      await page.addStyleTag({ content: ".tsqd-parent-container, .TanStackRouterDevtools { display: none !important; }" })
      const metrics = await page.evaluate(() => {
        const scroll = document.querySelector(".reader-scroll")
        const grid = document.querySelector(".news-grid")
        const search = document.querySelector("[cmdk-dialog]")
        const editor = document.querySelector(".admin-dialog")
        const menu = document.querySelector("#dropdown-menu")
        const compact = document.querySelector(".news-source-rail")
        const control = document.querySelector("#open-news-search")
        const header = document.querySelector(".reader-header .reader-frame")
        const main = document.querySelector("#main-content")
        const headerRect = header.getBoundingClientRect()
        const mainRect = main.getBoundingClientRect()
        return {
          bodyOverflow: document.documentElement.scrollWidth - window.innerWidth,
          shellOverflow: scroll.scrollWidth - scroll.clientWidth,
          aligned: Math.abs(headerRect.left + headerRect.right - mainRect.left - mainRect.right) <= 1
            && getComputedStyle(header).paddingInlineStart === getComputedStyle(main).paddingInlineStart,
          columns: grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length : undefined,
          compact: !!compact,
          control: control.getBoundingClientRect().height,
          overlayFits: [search, menu, editor].filter(Boolean).every(element => {
            const { left, top, right, bottom } = element.getBoundingClientRect()
            return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight
          }),
        }
      })
      const file = resolve(output, `${scene}-${name}.png`)
      await page.screenshot({ path: file, animations: "disabled" })
      assert.equal(errors.length, 0, `${scene}-${name}: ${errors.join(", ")}`)
      assert.ok(metrics.bodyOverflow <= 1 && metrics.shellOverflow <= 1, `${scene}-${name}: horizontal overflow ${JSON.stringify(metrics)}`)
      assert.ok(metrics.aligned && metrics.overlayFits && metrics.control >= 44, `${scene}-${name}: alignment, overlay or target size ${JSON.stringify(metrics)}`)
      if (scene === "news") {
        if (width < 768 || name === "landscape") {
          assert.ok(metrics.compact)
          await page.getByRole("button", { name: "下一个来源" }).click()
          await page.locator(".source-switcher").getByText("2 / 3").waitFor()
        } else {
          assert.equal(metrics.columns, width < 1024 ? 2 : 3)
        }
      }
      if (scene === "search" || scene === "menu") {
        await page.keyboard.press("Escape")
        await page.locator(scene === "search" ? "[cmdk-dialog]" : "#dropdown-menu").waitFor({ state: "hidden" })
      }
      if (scene === "admin-form") await checkAdminEditor(page)
      if (scene === "admin-loading" || scene === "admin-static-loading") {
        const dynamic = scene === "admin-loading"
        const heading = page.getByRole("heading", { name: dynamic ? "静态来源" : "分类预览", exact: true })
        const before = await heading.boundingBox()
        releaseSources()
        sourcesGate = undefined
        await page.getByRole("button", { name: dynamic ? "编辑Nature" : "编辑V2EX", exact: true }).waitFor()
        const after = await heading.boundingBox()
        const shift = after.y - before.y
        assert.equal(shift, 0, `${scene}-${name}: heading shifted ${shift}px`)
        console.log(`${scene}-${name}: heading shift ${shift}px`)
      }
      console.log(file)
    }
  } finally {
    releaseSources?.()
    await context.close()
  }
}

try {
  const requested = viewports.filter(({ name }) => !selectedViewports.size || selectedViewports.has(name))
  for (let offset = 0; offset < requested.length; offset += 3) {
    await Promise.all(requested.slice(offset, offset + 3).map(captureViewport))
  }
} finally {
  await browser.close()
}
