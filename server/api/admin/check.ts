import { defineEventHandler, setHeader } from "h3"
import { isAdminUser } from "#/utils/admin-auth"

/**
 * Admin 身份檢查 API
 * 前端用此 API 判斷當前登入使用者是否為 Admin，以控制「管理來源」按鈕的顯示
 *
 * GET /api/admin/check → { isAdmin: boolean }
 */
export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store")
  return {
    isAdmin: isAdminUser(event.context.user),
  }
})
