import { createError, defineEventHandler, getMethod, readBody, setHeader } from "h3"
import { type SourceOverrideTable, getOverrideTable } from "#/database/source-config"
import { assertAdmin } from "#/utils/admin-auth"

function parseOverrideTraits(body: Record<string, any>) {
  const hasAnyTrait = body.is_mainstream_media !== undefined
    || body.priority_weight !== undefined
    || body.tags !== undefined
    || body.badge_label !== undefined
  if (!hasAnyTrait) return undefined

  let tags: string | undefined
  if (body.tags !== undefined) {
    try {
      const parsed = typeof body.tags === "string" ? JSON.parse(body.tags) : body.tags
      tags = JSON.stringify(
        Array.isArray(parsed)
          ? parsed.filter((t): t is string => typeof t === "string").map(t => t.trim()).filter(Boolean).slice(0, 20)
          : [],
      )
    } catch {
      tags = "[]"
    }
  }

  let isMainstreamMedia: number | undefined
  if (body.is_mainstream_media !== undefined) {
    const num = Number(body.is_mainstream_media)
    if (!Number.isInteger(num) || num < -1 || num > 1) {
      throw createError({ statusCode: 400, message: "is_mainstream_media must be -1, 0, or 1" })
    }
    isMainstreamMedia = num
  }

  let priorityWeight: number | undefined
  if (body.priority_weight !== undefined) {
    const num = Number(body.priority_weight)
    if (!Number.isFinite(num) || num < -10000 || num > 10000) {
      throw createError({ statusCode: 400, message: "priority_weight must be a finite number" })
    }
    priorityWeight = Math.trunc(num)
  }

  let badgeLabel: string | undefined
  if (body.badge_label !== undefined) {
    badgeLabel = (body.badge_label ?? "").toString().trim().slice(0, 64)
  }

  return {
    is_mainstream_media: isMainstreamMedia,
    priority_weight: priorityWeight,
    tags,
    badge_label: badgeLabel,
  }
}

async function handleBulkOverride(table: SourceOverrideTable, body: any) {
  if (!Array.isArray(body.ids) || !body.ids.length || body.ids.length > 200
    || body.ids.some((id: unknown) => typeof id !== "string" || !id || id.length > 120)) {
    throw createError({ statusCode: 400, message: "ids must be an array of 1–200 valid source IDs" })
  }
  if (typeof body.is_hidden === "number") {
    await table.setHiddenBulk(body.ids, body.is_hidden)
    return { success: true, count: body.ids.length, is_hidden: body.is_hidden }
  }
  if (typeof body.is_deleted === "number") {
    await table.setDeletedBulk(body.ids, body.is_deleted)
    return { success: true, count: body.ids.length, is_deleted: body.is_deleted }
  }
  return null
}

async function handlePutOverride(table: SourceOverrideTable, body: any) {
  if (body?.action === "bulk" && Array.isArray(body.ids)) {
    const bulkResult = await handleBulkOverride(table, body)
    if (bulkResult) return bulkResult
  }

  if (!body || typeof body.id !== "string" || !body.id.trim() || body.id.length > 120) {
    throw createError({ statusCode: 400, message: "valid id string is required in body" })
  }

  if (body.is_deleted !== undefined) {
    const del = Number(body.is_deleted)
    if (del !== 0 && del !== 1) {
      throw createError({ statusCode: 400, message: "is_deleted must be 0 or 1" })
    }
    await table.setDeleted(body.id, del)
    return { success: true, id: body.id, is_deleted: del }
  }

  if (body.is_hidden !== 0 && body.is_hidden !== 1) {
    throw createError({ statusCode: 400, message: "id and binary is_hidden (0 or 1) are required in body" })
  }

  const traits = parseOverrideTraits(body)
  await table.upsert(body.id, body.is_hidden, traits)
  return { success: true, id: body.id, is_hidden: body.is_hidden, traits }
}

export default defineEventHandler(async (event) => {
  const method = event.method?.toUpperCase() || getMethod(event)

  if (method === "GET") {
    assertAdmin(event)
    setHeader(event, "Cache-Control", "no-store")
    const table = await getOverrideTable()
    if (!table) throw createError({ statusCode: 503, message: "Database unavailable" })
    return await table.getAll()
  }

  if (method === "PUT") {
    assertAdmin(event)
    const body = await readBody(event).catch(() => null)
    const table = await getOverrideTable()
    if (!table) throw createError({ statusCode: 503, message: "Database unavailable" })
    return await handlePutOverride(table, body)
  }

  throw createError({ statusCode: 405, message: "Method not allowed" })
})
