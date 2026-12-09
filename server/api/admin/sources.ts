import { type H3Event, createError, defineEventHandler, getMethod, getQuery, readBody, setHeader } from "h3"
import { sources } from "@shared/sources"
import { sanitizeHttpUrl } from "@shared/url"
import { validateFeedURL } from "#/utils/feed-url"
import { getCustomSourceTable } from "#/database/source-config"
import { assertAdmin } from "#/utils/admin-auth"

/**
 * Admin CRUD API for custom_sources
 * 所有操作皆校驗 event.context.user.id === ADMIN_GITHUB_ID
 *
 * GET    /api/admin/sources          → 列出所有自訂源（含 inactive）
 * POST   /api/admin/sources          → 新增自訂源
 * PUT    /api/admin/sources          → 更新自訂源
 * DELETE /api/admin/sources?id=xxx   → 刪除自訂源
 */

const VALID_PROVIDERS = ["rss", "rsshub", "buzzing"]
const VALID_TYPES = ["", "hottest", "realtime"]
const STRING_FIELDS = ["name", "feed_url", "home_url", "badge_label", "subdomain", "id"] as const
const DIRECT_UPDATE_KEYS = ["name", "subdomain", "provider", "feed_url", "type", "column_id", "color", "home_url"] as const
const NUMERIC_UPDATE_KEYS = ["is_active", "interval_ms", "is_mainstream_media", "priority_weight"] as const

function slugifyName(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "")
}

function parseTagsJson(raw: unknown): string {
  if (!raw) return "[]"
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw
    if (!Array.isArray(parsed)) return "[]"
    return JSON.stringify(
      parsed.filter((t): t is string => typeof t === "string").map(t => t.trim()).filter(Boolean).slice(0, 20),
    )
  } catch {
    return "[]"
  }
}

function validateSourceBody(body: any, method: "POST" | "PUT"): void {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw createError({ statusCode: 400, message: "Invalid source body" })
  }
  if (method === "PUT" && (typeof body.id !== "string" || !body.id)) {
    throw createError({ statusCode: 400, message: "id is required for update" })
  }
  if (body.provider !== undefined && !VALID_PROVIDERS.includes(body.provider)) {
    throw createError({ statusCode: 400, message: "Unknown provider" })
  }
  if (body.type !== undefined && (typeof body.type !== "string" || !VALID_TYPES.includes(body.type))) {
    throw createError({ statusCode: 400, message: "Invalid source type" })
  }
  if (body.column_id !== undefined && (typeof body.column_id !== "string" || !body.column_id.trim() || body.column_id.length > 32)) {
    throw createError({ statusCode: 400, message: "Invalid column_id" })
  }
  if (body.color !== undefined && (typeof body.color !== "string" || !body.color.trim() || body.color.length > 32)) {
    throw createError({ statusCode: 400, message: "Invalid color" })
  }
  if (body.is_active !== undefined && Number(body.is_active) !== 0 && Number(body.is_active) !== 1) {
    throw createError({ statusCode: 400, message: "Invalid is_active" })
  }
  if (body.is_mainstream_media !== undefined && Number(body.is_mainstream_media) !== 0 && Number(body.is_mainstream_media) !== 1) {
    throw createError({ statusCode: 400, message: "Invalid is_mainstream_media" })
  }
  if (body.priority_weight !== undefined && (!Number.isFinite(Number(body.priority_weight)) || Number(body.priority_weight) < -10000 || Number(body.priority_weight) > 10000)) {
    throw createError({ statusCode: 400, message: "Invalid priority_weight" })
  }
  if (body.interval_ms !== undefined && (!Number.isFinite(Number(body.interval_ms)) || Number(body.interval_ms) < 60_000 || Number(body.interval_ms) > 86400_000)) {
    throw createError({ statusCode: 400, message: "interval_ms must be between one minute and one day" })
  }
  for (const key of STRING_FIELDS) {
    const limit = key.endsWith("url") ? 2048 : 120
    if (body[key] !== undefined && (typeof body[key] !== "string" || body[key].length > limit)) {
      throw createError({ statusCode: 400, message: `Invalid ${key}` })
    }
  }
  if (body.subdomain && !/^[a-z0-9-]+$/.test(body.subdomain)) {
    throw createError({ statusCode: 400, message: "Invalid subdomain" })
  }
  if (body.feed_url) {
    try {
      body.feed_url = validateFeedURL(body.feed_url)
    } catch {
      throw createError({ statusCode: 400, message: "Invalid public feed URL" })
    }
  }
  if (body.home_url) {
    const rawHome = body.home_url.trim()
    const normalizedHome = rawHome.includes("://") || /^[a-z][a-z0-9+.-]*:/i.test(rawHome)
      ? rawHome
      : `https://${rawHome}`
    const safeHome = sanitizeHttpUrl(normalizedHome)
    if (!safeHome) {
      throw createError({ statusCode: 400, message: "Invalid home_url" })
    }
    body.home_url = safeHome
  }
}

function resolveSourceId(body: any, provider: string, subdomain: string): string {
  if (body.id) return body.id
  return provider === "buzzing"
    ? `buzzing-${subdomain}`
    : `rss-${slugifyName(body.name || "")}-${Math.random().toString(36).substring(2, 6)}`
}

function validateCreateRequirements(body: any, provider: string, subdomain: string, feedUrl: string): void {
  if (!body.name) throw createError({ statusCode: 400, message: "name is required" })
  if (provider === "buzzing" && !subdomain) throw createError({ statusCode: 400, message: "subdomain is required for buzzing provider" })
  if (provider !== "buzzing" && !feedUrl) throw createError({ statusCode: 400, message: "feed_url is required" })
}

function buildCreateSourceInput(body: any, id: string, provider: string, feed_url: string, subdomain: string) {
  return {
    id,
    name: body.name,
    subdomain,
    provider,
    feed_url,
    type: body.type || "",
    column_id: body.column_id || "world",
    color: body.color || "blue",
    home_url: body.home_url || (provider === "buzzing" ? `https://${subdomain}.buzzing.cc/` : ""),
    is_active: body.is_active !== undefined ? Number(body.is_active) : 1,
    interval_ms: Number(body.interval_ms) || 600000,
    is_mainstream_media: body.is_mainstream_media !== undefined ? Number(body.is_mainstream_media) : 0,
    priority_weight: body.priority_weight !== undefined ? Number(body.priority_weight) : 0,
    tags: parseTagsJson(body.tags),
    badge_label: (body.badge_label ?? "").toString().trim(),
  }
}

function buildUpdateSourcePatch(body: any) {
  const updates: Record<string, any> = {}
  for (const key of DIRECT_UPDATE_KEYS) {
    if (body[key] !== undefined) updates[key] = body[key]
  }
  for (const key of NUMERIC_UPDATE_KEYS) {
    if (body[key] !== undefined) updates[key] = Number(body[key])
  }
  if (body.badge_label !== undefined) updates.badge_label = body.badge_label.toString().trim()
  if (body.tags !== undefined) updates.tags = parseTagsJson(body.tags)
  return updates
}

async function handleGetSources(event: H3Event) {
  assertAdmin(event)
  setHeader(event, "Cache-Control", "no-store")
  const table = await getCustomSourceTable()
  if (!table) throw createError({ statusCode: 503, message: "Database unavailable" })
  return await table.getAll()
}

async function handleCreateOrUpdateSource(event: H3Event, method: "POST" | "PUT") {
  assertAdmin(event)
  const body = await readBody(event)
  validateSourceBody(body, method)

  const provider = body.provider || "rss"
  const feed_url = body.feed_url || ""
  const subdomain = body.subdomain || ""
  const id = resolveSourceId(body, provider, subdomain)

  if (method === "POST") validateCreateRequirements(body, provider, subdomain, feed_url)
  if (method === "PUT" && !id) throw createError({ statusCode: 400, message: "id is required for update" })
  if (!/^[\w-]{1,120}$/.test(id) || Object.prototype.hasOwnProperty.call(sources, id)) {
    throw createError({ statusCode: 400, message: "Invalid or reserved source ID" })
  }

  const table = await getCustomSourceTable()
  if (!table) throw createError({ statusCode: 503, message: "Database unavailable" })

  if (method === "POST") {
    if (await table.getById(id)) throw createError({ statusCode: 400, message: "Source ID already exists" })
    await table.create(buildCreateSourceInput(body, id, provider, feed_url, subdomain))
    return { success: true, id }
  }

  const existing = await table.getById(id)
  if (!existing) throw createError({ statusCode: 404, message: "Source not found" })
  const mergedProvider = body.provider ?? existing.provider
  const mergedSubdomain = body.subdomain ?? existing.subdomain
  const mergedFeedUrl = body.feed_url ?? existing.feed_url
  const mergedName = body.name ?? existing.name
  validateCreateRequirements({ name: mergedName }, mergedProvider, mergedSubdomain, mergedFeedUrl)
  await table.update(id, buildUpdateSourcePatch(body))
  return { success: true, id }
}

async function handleDeleteSource(event: H3Event) {
  assertAdmin(event)
  const body = await readBody<{ id: string }>(event).catch(() => null)
  const id = body?.id || getQuery(event).id as string
  if (!id) throw createError({ statusCode: 400, message: "id is required" })

  const table = await getCustomSourceTable()
  if (!table) throw createError({ statusCode: 503, message: "Database unavailable" })

  await table.delete(id)
  try {
    const db = useDatabase()
    for (const sql of [
      "DELETE FROM cache WHERE id = ?",
      "DELETE FROM source_status WHERE id = ?",
      "DELETE FROM source_overrides WHERE source_id = ?",
      "DELETE FROM source_refresh_locks WHERE id = ?",
    ]) {
      await db.prepare(sql).run(id).catch(() => {})
    }
  } catch {
    // Cleanup of companion tables is best-effort if they do not exist yet.
  }
  return { success: true, id }
}

export default defineEventHandler(async (event) => {
  const method = event.method?.toUpperCase() || getMethod(event)
  if (method === "GET") return await handleGetSources(event)
  if (method === "POST" || method === "PUT") return await handleCreateOrUpdateSource(event, method)
  if (method === "DELETE") return await handleDeleteSource(event)
  throw createError({ statusCode: 405, message: "Method not allowed" })
})
