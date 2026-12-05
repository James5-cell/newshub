const PRIVATE_IPV4_RE = /^(?:127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/

function isAllowedProtocol(protocol: string): boolean {
  return protocol === "http:" || protocol === "https:"
}

function isRestrictedHost(host: string): boolean {
  return host === "localhost"
    || host.endsWith(".localhost")
    || host.endsWith(".local")
    || PRIVATE_IPV4_RE.test(host)
    || host.startsWith("[")
}

export function validateFeedURL(input: string) {
  const url = new URL(input)
  const host = url.hostname.toLowerCase()
  const hasCredentials = Boolean(url.username || url.password)
  if (!isAllowedProtocol(url.protocol) || hasCredentials || isRestrictedHost(host)) {
    throw new Error("Use a public HTTP(S) feed URL without credentials")
  }
  return url.href
}
