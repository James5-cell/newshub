import process from "node:process"
import { createError, getHeader, getRequestIP } from "h3"
import type { H3Event } from "h3"
import { getRefreshControl } from "#/database/refresh-control"
import { myCrypto } from "#/utils/crypto"

export async function consumePublicLimit(event: H3Event, scope: string, limit: number, windowMs = 60_000) {
  const trustProxy = process.env.TRUST_PROXY === "true"
  const ip = (process.env.CF_PAGES ? getHeader(event, "cf-connecting-ip") : undefined)
    || getRequestIP(event, { xForwardedFor: trustProxy })
    || "unknown"
  const identity = await myCrypto(ip, "SHA-256")
  let control: Awaited<ReturnType<typeof getRefreshControl>>
  try {
    control = await getRefreshControl()
  } catch (err) {
    logger.error("Failed to initialize refresh control", err)
    throw createError({ statusCode: 503, message: "限流服务暂时不可用，请稍后重试" })
  }
  return control.consume(`${scope}:${identity}`, Date.now(), limit, windowMs)
}
