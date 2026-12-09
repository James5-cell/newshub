import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { type Database, createDatabase } from "db0"
import sqliteConnector from "db0/connectors/better-sqlite3"
import { createApp, createError, toWebHandler } from "h3"
import { SignJWT } from "jose"
import { getCustomSourceTable, getOverrideTable } from "#/database/source-config"
import { validateFeedURL } from "#/utils/feed-url"
import { assertAdmin, isAdminUser } from "#/utils/admin-auth"
import authHandler from "#/middleware/auth"
import sourcesHandler from "#/api/admin/sources"
import overridesHandler from "#/api/admin/source-overrides"
import checkHandler from "#/api/admin/check"

let db: Database
const JWT_SECRET = "test-admin-secret-key-at-least-32-chars"

async function signAdminJwt(userId = "admin-1") {
  return await new SignJWT({ id: userId, type: "github" })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("5m")
    .sign(new TextEncoder().encode(JWT_SECRET))
}

function createAdminApp() {
  const app = createApp()
  app.use(authHandler)
  app.use("/api/admin/check", checkHandler)
  app.use("/api/admin/sources", sourcesHandler)
  app.use("/api/admin/source-overrides", overridesHandler)
  return toWebHandler(app)
}

beforeEach(() => {
  vi.stubEnv("INIT_TABLE", "true")
  vi.stubEnv("JWT_SECRET", JWT_SECRET)
  vi.stubEnv("G_CLIENT_ID", "client-id")
  vi.stubEnv("G_CLIENT_SECRET", "client-secret")
  vi.stubEnv("ADMIN_GITHUB_ID", "admin-1")
  db = createDatabase(sqliteConnector({ name: ":memory:" }))
  vi.stubGlobal("useDatabase", () => db)
  vi.stubGlobal("createError", createError)
  vi.stubGlobal("logger", { success: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() })
})

afterEach(async () => {
  await db.dispose()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe("validateFeedURL", () => {
  it("accepts public http and https feed URLs", () => {
    expect(validateFeedURL("https://example.com/feed.xml")).toBe("https://example.com/feed.xml")
    expect(validateFeedURL("http://news.ycombinator.com/rss")).toBe("http://news.ycombinator.com/rss")
  })

  it("rejects credentials, non-http protocols, and local/private hosts", () => {
    const invalidUrls = [
      "ftp://example.com/feed.xml",
      "https://user:pass@example.com/feed.xml",
      "http://localhost:3000/feed.xml",
      "http://api.localhost/feed.xml",
      "http://printer.local/feed.xml",
      "http://127.0.0.1/feed.xml",
      "http://10.0.0.5/feed.xml",
      "http://192.168.1.10/feed.xml",
      "http://172.16.0.1/feed.xml",
      "http://169.254.169.254/latest/meta-data",
      "http://[::1]/feed.xml",
    ]
    for (const url of invalidUrls) {
      expect(() => validateFeedURL(url)).toThrow("Use a public HTTP(S) feed URL without credentials")
    }
  })
})

describe("admin auth helpers", () => {
  it("checks admin user identity safely", () => {
    expect(isAdminUser({ id: "admin-1" })).toBe(true)
    expect(isAdminUser({ id: "other-user" })).toBe(false)
    expect(isAdminUser(undefined)).toBe(false)

    vi.stubEnv("ADMIN_GITHUB_ID", "")
    expect(isAdminUser({ id: "admin-1" })).toBe(false)
  })

  it("throws 503 when ADMIN_GITHUB_ID is unset and 403 for non-admin events", () => {
    const nonAdminEvent = { context: { user: { id: "user-2" } } } as any
    expect(() => assertAdmin(nonAdminEvent)).toThrowError(/Forbidden/)

    const adminEvent = { context: { user: { id: "admin-1" } } } as any
    expect(() => assertAdmin(adminEvent)).not.toThrow()

    vi.stubEnv("ADMIN_GITHUB_ID", "")
    expect(() => assertAdmin(adminEvent)).toThrowError(/ADMIN_GITHUB_ID not configured/)
  })
})

describe("source-config database tables", () => {
  it("creates, updates, and deletes custom sources", async () => {
    const table = (await getCustomSourceTable())!
    await table.create({
      id: "rss-test-1",
      name: "Test Feed",
      subdomain: "",
      provider: "rss",
      feed_url: "https://example.com/rss.xml",
      type: "",
      column_id: "tech",
      color: "blue",
      is_active: 1,
      interval_ms: 600_000,
      home_url: "https://example.com/",
      is_mainstream_media: 1,
      priority_weight: 5,
      tags: "[\"tech\"]",
      badge_label: "RSS",
    })

    const created = await table.getById("rss-test-1")
    expect(created?.name).toBe("Test Feed")
    expect(created?.priority_weight).toBe(5)

    await table.update("rss-test-1", {})
    await table.update("rss-test-1", { name: "Updated Feed", priority_weight: 20, is_active: 0 })
    const updated = await table.getById("rss-test-1")
    expect(updated?.name).toBe("Updated Feed")
    expect(updated?.priority_weight).toBe(20)
    expect(updated?.is_active).toBe(0)

    await table.delete("rss-test-1")
    expect(await table.getById("rss-test-1")).toBeUndefined()
  })

  it("performs chunked bulk hide and delete operations across >20 items", async () => {
    const table = (await getOverrideTable())!
    const ids = Array.from({ length: 25 }, (_, i) => `source-${i + 1}`)

    await table.setHiddenBulk(ids, 1)
    const hidden = await table.getHidden()
    expect(hidden).toHaveLength(25)
    expect(hidden).toContain("source-25")

    await table.setHiddenBulk(ids, 0)
    expect(await table.getHidden()).toHaveLength(0)

    await table.setDeletedBulk(ids, 1)
    expect(await table.getHidden()).toHaveLength(25)

    await table.setDeletedBulk(ids, 0)
    expect(await table.getHidden()).toHaveLength(0)
  })
})

describe("admin HTTP endpoints", () => {
  it("enforces admin check and handles CRUD on /api/admin/sources", async () => {
    const handle = createAdminApp()
    const userToken = await signAdminJwt("regular-user")
    const adminToken = await signAdminJwt("admin-1")

    const checkUser = await handle(new Request("https://example.com/api/admin/check", {
      headers: { Authorization: `Bearer ${userToken}` },
    }))
    expect(await checkUser.json()).toEqual({ isAdmin: false })

    const checkAdmin = await handle(new Request("https://example.com/api/admin/check", {
      headers: { Authorization: `Bearer ${adminToken}` },
    }))
    expect(await checkAdmin.json()).toEqual({ isAdmin: true })

    const forbidden = await handle(new Request("https://example.com/api/admin/sources", {
      headers: { Authorization: `Bearer ${userToken}` },
    }))
    expect(forbidden.status).toBe(403)

    const reserved = await handle(new Request("https://example.com/api/admin/sources", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ id: "weibo", name: "Weibo", feed_url: "https://example.com/rss.xml" }),
    }))
    expect(reserved.status).toBe(400)

    const created = await handle(new Request("https://example.com/api/admin/sources", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        id: "rss-demo",
        name: "Demo",
        feed_url: "https://example.com/feed.xml",
        tags: ["ai", "news"],
      }),
    }))
    expect(created.status).toBe(200)
    expect(await created.json()).toEqual({ success: true, id: "rss-demo" })

    const listed = await handle(new Request("https://example.com/api/admin/sources", {
      headers: { Authorization: `Bearer ${adminToken}` },
    }))
    expect(listed.status).toBe(200)
    const rows = (await listed.json()) as any[]
    expect(rows).toHaveLength(1)
    expect(rows[0].id).toBe("rss-demo")

    const updated = await handle(new Request("https://example.com/api/admin/sources", {
      method: "PUT",
      headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ id: "rss-demo", name: "Demo v2", priority_weight: 10 }),
    }))
    expect(updated.status).toBe(200)

    const deleted = await handle(new Request("https://example.com/api/admin/sources?id=rss-demo", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` },
    }))
    expect(deleted.status).toBe(200)
  })

  it("handles bulk hide via /api/admin/source-overrides", async () => {
    const handle = createAdminApp()
    const adminToken = await signAdminJwt("admin-1")
    const ids = Array.from({ length: 24 }, (_, i) => `bulk-${i}`)

    const res = await handle(new Request("https://example.com/api/admin/source-overrides", {
      method: "PUT",
      headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "bulk", ids, is_hidden: 1 }),
    }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true, count: 24, is_hidden: 1 })

    const table = (await getOverrideTable())!
    expect(await table.getHidden()).toHaveLength(24)
  })

  it("preserves existing override traits on partial hide toggle and rejects non-standard feed ports", async () => {
    const handle = createAdminApp()
    const adminToken = await signAdminJwt("admin-1")

    const initial = await handle(new Request("https://example.com/api/admin/source-overrides", {
      method: "PUT",
      headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        id: "zhihu",
        is_hidden: 0,
        is_mainstream_media: 1,
        priority_weight: 42,
        tags: ["tech", "china"],
        badge_label: "精选",
      }),
    }))
    expect(initial.status).toBe(200)

    const partialToggle = await handle(new Request("https://example.com/api/admin/source-overrides", {
      method: "PUT",
      headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ id: "zhihu", is_hidden: 1 }),
    }))
    expect(partialToggle.status).toBe(200)

    const table = (await getOverrideTable())!
    const allRows = await table.getAll()
    const zhihuRow = allRows.find(r => r.source_id === "zhihu")
    expect(zhihuRow?.is_hidden).toBe(1)
    expect(zhihuRow?.is_mainstream_media).toBe(1)
    expect(zhihuRow?.priority_weight).toBe(42)
    expect(zhihuRow?.badge_label).toBe("精选")
    expect(zhihuRow?.tags).toBe("[\"tech\",\"china\"]")

    expect(() => validateFeedURL("https://example.com:6379/feed.xml")).toThrow("Use a public HTTP(S) feed URL without credentials")
  })
})
