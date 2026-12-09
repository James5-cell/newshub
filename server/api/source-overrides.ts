import { defineEventHandler, setHeader } from "h3"
import { getOverrideTable } from "#/database/source-config"

export default defineEventHandler(async (event) => {
  try {
    const table = await getOverrideTable()
    if (!table) {
      setHeader(event, "Cache-Control", "no-store")
      return { hiddenSourceIds: [] }
    }

    const hiddenIds = await table.getHidden()
    setHeader(event, "Cache-Control", "public, max-age=0, s-maxage=30, stale-while-revalidate=60")
    return { hiddenSourceIds: hiddenIds }
  } catch (err) {
    logger.error("Failed to fetch source overrides", err)
    setHeader(event, "Cache-Control", "no-store")
    return { hiddenSourceIds: [] }
  }
})
