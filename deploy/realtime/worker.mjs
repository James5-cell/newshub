// Cloudflare cron Worker: keeps the shared D1 cache warm without visitors.
// Each round calls the bounded refresh endpoint (max 3 due sources per call, most overdue
// first). Rounds run sequentially so every call sees the previous round's fresh cache and
// picks the next batch; D1 leases and failure backoff still prevent duplicate scraping.
const MAX_ROUNDS = 8

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil((async () => {
      if (!env.CRON_SECRET) throw new Error("CRON_SECRET is not configured")
      const url = new URL("/api/cron/refresh-all", env.NEWSHUB_URL)
      if (url.protocol !== "https:") throw new Error("NEWSHUB_URL must use HTTPS")

      const total = { rounds: 0, refreshed: 0, failed: 0, deferred: 0 }
      const errors = []
      for (let round = 0; round < MAX_ROUNDS; round++) {
        const response = await fetch(url, {
          method: "POST",
          headers: { "x-cron-secret": env.CRON_SECRET },
          signal: AbortSignal.timeout(90_000),
        })
        if (!response.ok) throw new Error(`Scheduled refresh failed: ${response.status}`)
        const { summary = {}, errors: roundErrors = [] } = await response.json()
        total.rounds++
        total.refreshed += summary.refreshed ?? 0
        total.failed += summary.failed ?? 0
        total.deferred = summary.deferred ?? 0
        errors.push(...roundErrors)
        // Stop once nothing is left due, or a round made no attempt at all.
        if (!total.deferred || !((summary.refreshed ?? 0) + (summary.failed ?? 0))) break
      }
      console.log(JSON.stringify({ event: "scheduled-refresh", ...total }))
      if (errors.length) console.warn("Sources failed", JSON.stringify(errors.slice(0, 10)))
    })())
  },
}
