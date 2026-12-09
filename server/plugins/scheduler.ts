import process from "node:process"
import { getRefreshDefinitions, refreshAllSources, refreshSourceBatch } from "../utils/refresh"

export default defineNitroPlugin((nitroApp) => {
  // Disable scheduler in serverless / worker environments (like Cloudflare Pages or Vercel)
  // Cloudflare Workers disallow calling setInterval/setTimeout in the global/initialization scope.
  if (
    typeof (globalThis as any).caches !== "undefined"
    || typeof (globalThis as any).WebSocketPair !== "undefined"
    || process.env.CF_PAGES
    || process.env.VERCEL
  ) {
    logger.info("Serverless/Cloudflare environment detected, scheduler plugin disabled.")
    return
  }

  logger.success("Initializing realtime scheduler (every minute) and twice-daily full refresh...")

  // Keep the same shared cache warm even without visitors.
  let realtimeRunning = false
  let fullRefreshRunning = false
  let lastFullRefreshSlot = ""

  const timer = setInterval(async () => {
    const tickStartedAt = new Date()

    if (!realtimeRunning && !fullRefreshRunning) {
      realtimeRunning = true
      try {
        const realtime = (await getRefreshDefinitions()).filter(source => source.realtime).map(source => source.id)
        if (realtime.length) await refreshSourceBatch(realtime)
      } catch (error) {
        logger.error("Realtime scheduled refresh failed", error)
      } finally {
        realtimeRunning = false
      }
    }

    // Calculate tick start time in UTC+8 so slow realtime batches cannot skip 00:00 / 12:00 slots.
    const utcTime = tickStartedAt.getTime() + (tickStartedAt.getTimezoneOffset() * 60000)
    const utc8Time = new Date(utcTime + (3600000 * 8))
    const hours = utc8Time.getHours()
    const minutes = utc8Time.getMinutes()
    const slotKey = `${utc8Time.getFullYear()}-${utc8Time.getMonth() + 1}-${utc8Time.getDate()}-${hours}`

    if ((hours === 0 || hours === 12) && minutes < 2 && lastFullRefreshSlot !== slotKey && !fullRefreshRunning) {
      lastFullRefreshSlot = slotKey
      fullRefreshRunning = true
      logger.info(`Scheduler triggered at ${hours.toString().padStart(2, "0")}:00 UTC+8. Running full refresh...`)
      try {
        const results = await refreshAllSources()
        const succeeded = results.filter(r => r.success).length
        const failed = results.filter(r => !r.success).length
        logger.success(`Scheduled full refresh completed. Succeeded: ${succeeded}, Failed: ${failed}`)
      } catch (err) {
        logger.error("Failed running scheduled full refresh:", err)
      } finally {
        fullRefreshRunning = false
      }
    }
  }, 60 * 1000)

  timer.unref?.()
  nitroApp.hooks.hook("close", () => {
    clearInterval(timer)
  })
})
