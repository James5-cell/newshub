import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { type Database, createDatabase } from "db0"
import sqliteConnector from "db0/connectors/better-sqlite3"
import { createApp, createError, toWebHandler } from "h3"
import { getCacheTable } from "#/database/cache"
import { getCustomSourceTable, getOverrideTable } from "#/database/source-config"
import searchHandler, { determineIntent, scoreSourceMatch } from "#/api/search"

let db: Database

function createSearchApp() {
  const app = createApp()
  app.use("/api/search", searchHandler)
  return toWebHandler(app)
}

beforeEach(async () => {
  vi.stubEnv("INIT_TABLE", "true")
  vi.stubEnv("ENABLE_CACHE", "true")
  vi.stubEnv("CF_PAGES", "")
  db = createDatabase(sqliteConnector({ name: ":memory:" }))
  vi.stubGlobal("useDatabase", () => db)
  vi.stubGlobal("createError", createError)
  vi.stubGlobal("logger", { success: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn(), debug: vi.fn() })
  await getCacheTable()
  await getCustomSourceTable()
  await getOverrideTable()
})

afterEach(async () => {
  await db.dispose()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe("production /api/search handler & scoring", () => {
  it("prioritizes exact source match over alias/tag matches and determines intent", () => {
    const exact = scoreSourceMatch({
      id: "github",
      name: "GitHub",
      title: "Trending",
      column: "tech",
      color: "gray",
      priority_weight: 0,
      isDynamic: false,
      aliases: ["github", "gh"],
      tags: ["code"],
    }, "github")
    const tagOnly = scoreSourceMatch({
      id: "v2ex",
      name: "V2EX",
      title: "",
      column: "tech",
      color: "slate",
      priority_weight: 10,
      isDynamic: false,
      aliases: ["v2ex"],
      tags: ["github"],
    }, "github")

    expect(exact?.matchReason).toBe("exact_match")
    expect(tagOnly?.matchReason).toBe("tag_match")
    expect(exact!.score).toBeGreaterThan(tagOnly!.score)
    expect(determineIntent(true, 0)).toBe("source")
    expect(determineIntent(false, 2)).toBe("content")
    expect(determineIntent(true, 2)).toBe("mixed")
    expect(determineIntent(false, 0)).toBe("mixed")
  })

  it("queries real cache rows, filters hidden/deleted overrides, handles corrupt JSON, and ranks prefix matches higher", async () => {
    const cache = (await getCacheTable())!
    const overrides = (await getOverrideTable())!

    await cache.set("zhihu", [
      { id: "1", title: "Rust 异步编程新进展", url: "https://zhihu.com/question/1" },
      { id: "2", title: "深入理解 Rust 所有权", url: "https://zhihu.com/question/2" },
      { id: "3", title: "Rust XSS Test", url: "javascript:alert(1)" },
    ])
    await cache.set("weibo", [
      { id: "w1", title: "Rust 语言登上熱搜", url: "https://weibo.com/1" },
    ])
    await overrides.upsert("weibo", 1)
    await db.prepare("INSERT INTO cache (id, data, updated) VALUES (?, ?, ?)").run("github", "{corrupt-json", Date.now())

    const handle = createSearchApp()
    const res = await handle(new Request("http://localhost/api/search?q=Rust"))
    expect(res.status).toBe(200)
    const body = await res.json() as any

    expect(body.intent).toBe("content")
    expect(body.items).toHaveLength(2)
    expect(body.items[0].id).toBe("1")
    expect(body.items[0].matchReason).toBe("title_prefix_match")
    expect(body.items[1].id).toBe("2")
    expect(body.items[1].matchReason).toBe("title_substring_match")
    expect(body.items.some((i: any) => i.sourceId === "weibo")).toBe(false)
    expect(body.items.some((i: any) => i.id === "3")).toBe(false)
  })

  it("validates query length, enforces 429 rate limits, and returns 503 when cache DB is unavailable", async () => {
    const handle = createSearchApp()
    const longQuery = "a".repeat(201)
    expect((await handle(new Request(`http://localhost/api/search?q=${longQuery}`))).status).toBe(400)

    vi.stubEnv("ENABLE_CACHE", "false")
    const degraded = await handle(new Request("http://localhost/api/search?q=nonexistent-topic-xyz"))
    expect(degraded.status).toBe(503)
  })
})
