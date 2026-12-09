import process from "node:process"
import { createError, defineEventHandler, isError, readBody, setHeader } from "h3"
import { verifyPrimitiveMetadata } from "@shared/verify"
import { initializeTable } from "#/database/init"
import { UserTable } from "#/database/user"

const MAX_SYNC_PAYLOAD_BYTES = 64 * 1024

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store")
  try {
    const { id } = event.context.user
    const db = useDatabase()
    if (!db) throw new Error("Not found database")
    const userTable = new UserTable(db)
    if (process.env.INIT_TABLE !== "false") await initializeTable(db, "user", () => userTable.init())
    let row
    if (event.method === "POST") {
      const parsed = verifyPrimitiveMetadata(await readBody(event))
      const serialized = JSON.stringify({
        data: parsed.data,
        manualOrderByColumn: parsed.manualOrderByColumn ?? {},
      })
      if (serialized.length > MAX_SYNC_PAYLOAD_BYTES) {
        throw createError({ statusCode: 413, message: "Sync payload exceeds maximum size" })
      }
      const clampedUpdatedTime = Math.min(parsed.updatedTime, Date.now() + 60_000)
      row = await userTable.setData(id, serialized, clampedUpdatedTime)
    } else {
      row = await userTable.getData(id)
    }
    const stored = row.data ? JSON.parse(row.data) : undefined
    // Before sort preferences were synced, the JSON column held the lists directly.
    const snapshot = stored?.data && !Array.isArray(stored.data) ? stored : { data: stored, manualOrderByColumn: {} }
    return {
      ...snapshot,
      updatedTime: row.updated,
      ...(event.method === "POST" && { success: true }),
    }
  } catch (e) {
    if (isError(e)) throw e
    if (e instanceof Error && (e.name === "ZodError" || e.name === "MetadataValidationError")) {
      throw createError({ statusCode: 400, message: "Invalid sync payload" })
    }
    logger.error(e)
    throw createError({
      statusCode: 500,
      message: "Internal Server Error",
    })
  }
})
