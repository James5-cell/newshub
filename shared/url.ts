export function sanitizeHttpUrl(input?: string | null): string {
  if (typeof input !== "string") return ""
  const trimmed = input.trim()
  if (!trimmed) return ""
  try {
    const url = new URL(trimmed)
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.href
    }
  } catch {
    // invalid URL
  }
  return ""
}
