import process from "node:process"
import { type H3Event, createError } from "h3"

export function isAdminUser(user?: { id?: string | number }): boolean {
  const adminId = process.env.ADMIN_GITHUB_ID
  if (!adminId || !user?.id) return false
  return String(user.id) === String(adminId)
}

export function assertAdmin(event: H3Event): void {
  if (!process.env.ADMIN_GITHUB_ID) {
    throw createError({ statusCode: 503, message: "ADMIN_GITHUB_ID not configured" })
  }
  if (!isAdminUser(event.context.user)) {
    throw createError({ statusCode: 403, message: "Forbidden: Admin access only" })
  }
}
