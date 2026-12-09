import { defineEventHandler, setHeader } from "h3"
import { getCustomSourceTable } from "#/database/source-config"

/**
 * 公开 API：读取所有 is_active = 1 的动态源清单
 */
export default defineEventHandler(async (event) => {
  try {
    const customTable = await getCustomSourceTable()
    if (!customTable) {
      setHeader(event, "Cache-Control", "no-store")
      return []
    }
    const activeSources = await customTable.getActive()
    setHeader(event, "Cache-Control", "public, max-age=0, s-maxage=30, stale-while-revalidate=60")
    return activeSources.map(s => ({
      id: s.id,
      name: s.name,
      subdomain: s.subdomain,
      provider: s.provider,
      type: s.type || undefined,
      column: s.column_id,
      color: s.color || "blue",
      interval: s.interval_ms || 600000,
      home: s.home_url || (s.provider === "buzzing" ? `https://${s.subdomain}.buzzing.cc/` : ""),
      title: s.badge_label || s.name,
    }))
  } catch (e: any) {
    logger.error("failed to get custom sources", e)
    setHeader(event, "Cache-Control", "no-store")
    return []
  }
})
