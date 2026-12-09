const PRIVATE_IPV4_RE = /^(?:127\.|0\.|10\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|192\.0\.0\.|192\.0\.2\.|192\.168\.|198\.1[89]\.|198\.51\.100\.|203\.0\.113\.|2(?:2[4-9]|[34]\d|5[0-5])\.)/
const ALLOWED_PORTS = new Set(["", "80", "443"])

function isAllowedProtocol(protocol: string): boolean {
  return protocol === "http:" || protocol === "https:"
}

function isRestrictedHost(host: string): boolean {
  const normalized = host.replace(/\.+$/, "")
  return !normalized
    || !normalized.includes(".")
    || normalized === "localhost"
    || normalized.endsWith(".localhost")
    || normalized.endsWith(".local")
    || normalized.endsWith(".internal")
    || normalized.endsWith(".arpa")
    || PRIVATE_IPV4_RE.test(normalized)
    || normalized.startsWith("[")
}

export function validateFeedURL(input: string) {
  const url = new URL(input)
  const host = url.hostname.toLowerCase()
  const hasCredentials = Boolean(url.username || url.password)
  if (!isAllowedProtocol(url.protocol) || !ALLOWED_PORTS.has(url.port) || hasCredentials || isRestrictedHost(host)) {
    throw new Error("Use a public HTTP(S) feed URL without credentials")
  }
  return url.href
}
