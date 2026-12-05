import { safeStorage } from "@shared/storage"
import { safeParseString } from "~/utils"

export interface AdminSource {
  id: string
  name: string
  subdomain?: string
  provider?: string
  feed_url?: string
  type: string
  column_id: string
  color: string
  is_active: number
  interval_ms: number
  home_url: string
  created_at: number
  updated_at: number
  is_mainstream_media?: number
  priority_weight?: number
  tags?: string
  badge_label?: string
}

export interface StaticOverride {
  source_id: string
  is_hidden: number
  is_mainstream_media?: number
  priority_weight?: number
  tags?: string
  badge_label?: string
  is_deleted?: number
}

export interface StaticSourceEntry {
  id: string
  name: string
  color?: string
  column_id?: string
  type?: string
  is_active: number
  is_deleted: number
  override?: StaticOverride
}

export const EMPTY_OVERRIDE: Partial<StaticOverride> = {}
export const STATIC_COLLAPSED_COUNT = 8
export const PREVIEW_COLLAPSED_COUNT = 5

export function getAuthHeaders(): Record<string, string> {
  const jwt = safeParseString(safeStorage.getItem("jwt"))
  return jwt ? { Authorization: `Bearer ${jwt}` } : {}
}

export function normalizeCommaTags(raw: string): string[] {
  const seen = new Set<string>()
  return raw
    .split(",")
    .map(t => t.trim())
    .filter(Boolean)
    .filter((t) => {
      const key = t.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
}

export function parseTagsArray(raw?: string): string[] {
  if (!raw || raw === "[]") return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}
