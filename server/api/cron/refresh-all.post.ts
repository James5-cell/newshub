import process from "node:process"
import { createError, defineEventHandler, getHeader } from "h3"
import { verifyCronSecret } from "#/utils/cron-auth"
import { getRefreshDefinitions, refreshAllSources, refreshSourceBatch } from "#/utils/refresh"

export default defineEventHandler(async (event) => {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    throw createError({
      statusCode: 503,
      message: "CRON_SECRET environment variable is not configured.",
    })
  }

  if (!await verifyCronSecret(getHeader(event, "x-cron-secret"), cronSecret)) {
    throw createError({
      statusCode: 401,
      message: "Unauthorized: Invalid x-cron-secret header.",
    })
  }

  logger.info("Cron API endpoint triggered. Running full refresh...")
  try {
    // On Cloudflare Pages/Workers, stay within subrequest and CPU limits by running a bounded batch.
    if (process.env.CF_PAGES || "WebSocketPair" in globalThis) {
      const definitions = await getRefreshDefinitions()
      if (!definitions.length) return { status: "success", summary: { checked: 0 } }
      const batchResult = await refreshSourceBatch(definitions.map(d => d.id), definitions)
      return {
        status: "success",
        message: "Bounded refresh completed.",
        summary: batchResult.summary,
        errors: batchResult.errors,
      }
    }

    const results = await refreshAllSources()
    const succeeded = results.filter(r => r.success).length
    const failed = results.filter(r => !r.success).length

    return {
      status: "success",
      message: "Full refresh completed.",
      summary: {
        total: results.length,
        succeeded,
        failed,
      },
      details: results.map(r => ({ id: r.id, success: r.success, error: r.error?.message })),
    }
  } catch (err) {
    logger.error("Cron full refresh failed:", err)
    throw createError({
      statusCode: 500,
      message: "Failed to refresh sources.",
    })
  }
})
