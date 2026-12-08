import { createError, defineEventHandler, setHeader } from "h3"
import { sources } from "@shared/sources"
import { getSourceStatusTable, getUserRefreshLimitsTable } from "#/database/status"
import { getCustomSourceTable, getOverrideTable } from "#/database/source-config"
import { isAdminUser } from "#/utils/admin-auth"

export default defineEventHandler(async (event) => {
  try {
    const statusTable = await getSourceStatusTable()
    if (!statusTable) {
      throw new Error("Cannot load source status table")
    }

    const admin = isAdminUser(event.context.user)
    setHeader(event, "Cache-Control", "private, no-store")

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
    if (admin && event.context.user?.id) {
      const limitsTable = await getUserRefreshLimitsTable()
      if (limitsTable) {
        const limitInfo = await limitsTable.get(event.context.user.id)
        userLimit = limitInfo
          ? { count: limitInfo.count, limit: 50, resetAt: limitInfo.reset_at }
          : { count: 0, limit: 50, resetAt: 0 }
      }
    }

    return {
      status: "success",
      data: result,
      userLimit,
    }
  } catch (err) {
    logger.error("Failed to fetch source status:", err)
    throw createError({
      statusCode: 500,
      message: "Internal Server Error",
    })
  }
})
