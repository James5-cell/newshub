import process from "node:process"
import { type H3Event, createError, defineEventHandler, readBody, setHeader } from "h3"
import { ADMIN_REFRESH_LIMIT, MAX_REFRESH_SOURCES, PUBLIC_REFRESH_LIMIT, PUBLIC_REFRESH_WINDOW, REFRESH_BATCH_SIZE } from "@shared/refresh-policy"
import type { RefreshResponse } from "@shared/types"
import { getUserRefreshLimitsTable } from "#/database/status"
import { isAdminUser } from "#/utils/admin-auth"
import { consumePublicLimit } from "#/utils/public-limit"
import { refreshAllSources, refreshSource, refreshSourceBatch } from "#/utils/refresh"

function parseRefreshIds(body: any): string[] {
  const input = body?.sources ?? (body?.source ? [body.source] : null)
  const invalid = !Array.isArray(input)
    || !input.length
    || input.length > MAX_REFRESH_SOURCES
    || input.some(id => typeof id !== "string" || !id || id.length > 120)
  if (invalid) {
    throw createError({ statusCode: 400, message: `请选择 1–${MAX_REFRESH_SOURCES} 个有效来源` })
  }
  return [...new Set(input)] as string[]
}

async function handleAdminForceRefresh(event: H3Event, ids: string[]) {
  const user = event.context.user
  if (!isAdminUser(user)) {
    throw createError({ statusCode: 403, message: "全站或强制更新仅供管理员使用，普通刷新无需登录" })
  }
  if ((process.env.CF_PAGES && ids.includes("all")) || (!ids.includes("all") && ids.length > REFRESH_BATCH_SIZE)) {
    throw createError({ statusCode: 400, message: `请分批更新，每批最多 ${REFRESH_BATCH_SIZE} 个来源` })
  }
  const limits = await getUserRefreshLimitsTable()
  if (!limits) throw createError({ statusCode: 503, message: "限流服务暂时不可用" })
  const updatedLimit = await limits.increment(user.id)
  if (!updatedLimit) throw createError({ statusCode: 429, message: "管理员刷新次数已达上限，请稍后重试" })

  const results = ids.includes("all")
    ? (await refreshAllSources({ force: true })).map(r => ({
        id: r.id,
        success: r.success,
        ...(r.error ? { error: r.error.message } : {}),
      }))
    : await Promise.all(ids.map(async (id) => {
      try {
        const result = await refreshSource(id, { force: true })
        return { id, success: result.status !== "stale" }
      } catch (error) {
        return { id, success: false, error: error instanceof Error ? error.message : String(error) }
      }
    }))

  return {
    status: "success",
    results,
    rateLimit: { count: updatedLimit.count, limit: ADMIN_REFRESH_LIMIT, resetAt: updatedLimit.reset_at },
  }
}

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store")
  const body = await readBody(event)
  const ids = parseRefreshIds(body)
  const force = body.force === true || ids.includes("all")
  if (force) {
    return await handleAdminForceRefresh(event, ids)
  }

  const { allowed, ...rateLimit } = await consumePublicLimit(event, "refresh", PUBLIC_REFRESH_LIMIT, PUBLIC_REFRESH_WINDOW)
  if (!allowed) {
    setHeader(event, "Retry-After", Math.max(1, Math.ceil((rateLimit.resetAt - Date.now()) / 1000)))
    throw createError({ statusCode: 429, message: "刷新过于频繁，请稍后重试", data: { rateLimit } })
  }
  const result = await refreshSourceBatch(ids)
  return { status: "success", ...result, rateLimit } satisfies RefreshResponse
})
