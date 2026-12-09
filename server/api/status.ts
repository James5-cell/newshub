import { createError, defineEventHandler, setHeader } from "h3"
import { ADMIN_REFRESH_LIMIT } from "@shared/refresh-policy"
import { sources } from "@shared/sources"
import { getSourceStatusTable, getUserRefreshLimitsTable } from "#/database/status"
import { getCustomSourceTable, getOverrideTable } from "#/database/source-config"
import { isAdminUser } from "#/utils/admin-auth"

export default defineEventHandler(async (event) => {
  try {
    const statusTable = await getSourceStatusTable()
    if (!statusTable) {
      throw createError({ statusCode: 503, message: "Status service unavailable" })
    }

    const admin = isAdminUser(event.context.user)
    const [statuses, customTable, overrideTable] = await Promise.all([
      statusTable.getAll(),
      getCustomSourceTable(),
      getOverrideTable(),
    ])
    const statusMap = new Map(statuses.map(s => [s.id, s]))
    const hidden = new Set(overrideTable ? await overrideTable.getHidden() : [])

    // Retrieve all active canonical source IDs (skipping redirect aliases and hidden sources).
    const staticIds = Object.entries(sources)
      .filter(([id, source]) => !source.redirect && !hidden.has(id))
      .map(([id]) => id)

    const customSources = customTable ? await customTable.getActive() : []
    const customIds = customSources.map(cs => cs.id).filter(id => !hidden.has(id))

    const allIds = Array.from(new Set([...staticIds, ...customIds]))

    const result = allIds.map((id) => {
      const dbStatus = statusMap.get(id)
      return {
        id,
        last_attempt_at: dbStatus?.last_attempt_at ?? 0,
        last_success_at: dbStatus?.last_success_at ?? 0,
        status: dbStatus?.status ?? "unknown",
        error_message: admin ? (dbStatus?.error_message ?? "") : "",
      }
    })

    let userLimit = null
    const now = Date.now()
    if (admin && event.context.user?.id) {
      const limitsTable = await getUserRefreshLimitsTable()
      if (limitsTable) {
        const limitInfo = await limitsTable.get(event.context.user.id)
        const activeWindow = limitInfo && limitInfo.reset_at > now
        userLimit = activeWindow
          ? { count: limitInfo.count, limit: ADMIN_REFRESH_LIMIT, resetAt: limitInfo.reset_at }
          : { count: 0, limit: ADMIN_REFRESH_LIMIT, resetAt: 0 }
      }
    }

    setHeader(
      event,
      "Cache-Control",
      admin ? "private, no-store" : "public, max-age=0, s-maxage=15, stale-while-revalidate=30",
    )

    return {
      status: "success",
      data: result,
      userLimit,
    }
  } catch (err: any) {
    if (err?.statusCode === 503) throw err
    logger.error("Failed to fetch source status:", err)
    throw createError({
      statusCode: 503,
      message: "Status service temporarily unavailable",
    })
  }
})
