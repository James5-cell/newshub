import { createError, defineEventHandler, setHeader } from "h3"

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store")
  const timestamp = Date.now()
  try {
    const db = useDatabase()
    if (!db) {
      throw createError({ statusCode: 503, message: "Database unavailable" })
    }
    await db.prepare("SELECT 1").get()
    return {
      status: "ok",
      db: true,
      timestamp,
    }
  } catch (err: any) {
    if (err?.statusCode === 503) throw err
    logger.error("Health check failed:", err)
    throw createError({
      statusCode: 503,
      message: "Service degraded: database check failed",
    })
  }
})
