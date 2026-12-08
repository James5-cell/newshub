import { createError, defineEventHandler, getQuery, setHeader } from "h3"
import { consumePublicLimit } from "#/utils/public-limit"
import { refreshSource } from "#/utils/refresh"

export default defineEventHandler(async (event) => {
  const { id } = getQuery(event)
  if (typeof id !== "string" || !id || id.length > 120) {
    throw createError({ statusCode: 400, message: "请提供有效的来源 ID" })
  }
  // `latest` never bypasses the shared source cooldown, including for logged-in readers.
  setHeader(event, "Cache-Control", "no-store")
  return refreshSource(id, {
    beforeRefresh: async () => {
      const { allowed, ...rateLimit } = await consumePublicLimit(event, "source", 30, 60_000)
      if (!allowed) {
        setHeader(event, "Retry-After", Math.max(1, Math.ceil((rateLimit.resetAt - Date.now()) / 1000)))
        throw createError({ statusCode: 429, message: "请求过于频繁，请稍后重试", data: { rateLimit } })
      }
    },
  })
})
