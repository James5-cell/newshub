import process from "node:process"
import { type H3Event, createError, defineEventHandler, getCookie, getHeader, getRequestURL } from "h3"
import { jwtVerify } from "jose"

const REQUIRED_AUTH_ENV = ["JWT_SECRET", "G_CLIENT_ID", "G_CLIENT_SECRET"] as const
const PUBLIC_API_PATHS = [
  "/api/s",
  "/api/s/entire",
  "/api/latest",
  "/api/mcp",
  "/api/status",
  "/api/refresh",
  "/api/search",
  "/api/source-categories",
  "/api/source-overrides",
  "/api/custom-sources",
  "/api/enable-login",
]
const AUTH_INSPECTED_PREFIXES = ["/api/s", "/api/me", "/api/admin", "/api/refresh", "/api/status"]
const STRICT_AUTH_PREFIXES = ["/api/me", "/api/admin"]
const STRICT_AUTH_EXEMPT_PATHS = new Set(["/api/me/logout"])
const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"]

function matchesApiPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

function handleDisabledLogin(event: H3Event, pathname: string) {
  event.context.disabledLogin = true
  if (!PUBLIC_API_PATHS.includes(pathname) && !pathname.startsWith("/api/cron/")) {
    throw createError({ statusCode: 506, message: "Server not configured, disable login" })
  }
}

async function verifyRequestSession(event: H3Event, url: URL) {
  const cookie = getCookie(event, "newshub_session")
  const token = cookie || getHeader(event, "Authorization")?.replace(/^Bearer\s+/i, "")?.trim()
  const origin = getHeader(event, "origin")
  const secFetchSite = getHeader(event, "sec-fetch-site")
  if (cookie && !SAFE_METHODS.includes(event.method)) {
    const originMismatch = Boolean(origin && origin !== url.origin)
    const crossSiteFetch = Boolean(!origin && secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none")
    if (originMismatch || crossSiteFetch) {
      throw createError({ statusCode: 403, message: "Cross-origin session request denied" })
    }
  }

  const requireAuth = STRICT_AUTH_PREFIXES.some(prefix => matchesApiPrefix(url.pathname, prefix))
    && !STRICT_AUTH_EXEMPT_PATHS.has(url.pathname)
  if (!token) {
    if (requireAuth) throw createError({ statusCode: 401, message: "JWT verification failed" })
    return
  }

  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(process.env.JWT_SECRET), { algorithms: ["HS256"] }) as {
      payload?: { id?: string, type?: string, name?: string, avatar?: string, iss?: string }
    }
    if (payload?.iss !== "newshub-oauth" && payload?.id && payload?.type) {
      event.context.user = {
        id: payload.id,
        type: payload.type,
        name: payload.name,
        avatar: payload.avatar,
      }
    }
  } catch {
    if (requireAuth) throw createError({ statusCode: 401, message: "JWT verification failed" })
    logger.warn("JWT verification failed")
  }

  if (requireAuth && !event.context.user?.id) {
    throw createError({ statusCode: 401, message: "JWT verification failed" })
  }
}

export default defineEventHandler(async (event) => {
  const url = getRequestURL(event)
  if (url.pathname !== "/api" && !url.pathname.startsWith("/api/")) return

  if (REQUIRED_AUTH_ENV.some(k => !process.env[k])) {
    handleDisabledLogin(event, url.pathname)
    return
  }

  if (AUTH_INSPECTED_PREFIXES.some(prefix => matchesApiPrefix(url.pathname, prefix))) {
    await verifyRequestSession(event, url)
  }
})
