import { Buffer } from "node:buffer"
import iconv from "iconv-lite"
import { validateFeedURL } from "./feed-url"

function extractCharset(contentType: string | null): string | undefined {
  if (!contentType) return undefined
  const match = /charset\s*=\s*["']?([^;"'\s]+)/i.exec(contentType)
  return match?.[1]?.trim().toLowerCase()
}

function extractXmlEncoding(bytes: Uint8Array): string | undefined {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 256))
  const match = /<\?xml[^>]*encoding\s*=\s*["']([^"']+)["']/i.exec(head)
  return match?.[1]?.trim().toLowerCase()
}

function decodeBuffer(bytes: Uint8Array, charset?: string): string {
  const normalized = charset?.replace(/^["']|["']$/g, "").toLowerCase()
  if (!normalized || normalized === "utf-8" || normalized === "utf8") {
    return new TextDecoder().decode(bytes)
  }
  if (iconv.encodingExists(normalized)) {
    return iconv.decode(Buffer.from(bytes), normalized)
  }
  return new TextDecoder().decode(bytes)
}

export const DEFAULT_MAX_FEED_BYTES = 3 * 1024 * 1024

// Bound downloaded bytes before XML/JSON parsing, including chunked responses.
export async function fetchFeed(url: string, signal?: AbortSignal, maxBytes = DEFAULT_MAX_FEED_BYTES): Promise<string> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (signal?.aborted) controller.abort()
  signal?.addEventListener("abort", abort, { once: true })
  const timer = setTimeout(abort, 10_000)
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  try {
    let target = validateFeedURL(url)
    let response: Response | undefined
    for (let hop = 0; hop < 4; hop++) {
      response = await fetch(target, { signal: controller.signal, redirect: "manual", headers: { "User-Agent": "NewsHub RSS Reader" } })
      if (![301, 302, 303, 307, 308].includes(response.status)) break
      await response.body?.cancel()
      const location = response.headers.get("location")
      if (!location) throw new Error("Feed redirect has no location")
      target = validateFeedURL(new URL(location, target).href)
      response = undefined
    }
    if (!response) throw new Error("Too many feed redirects")
    if (response.headers.get("cf-mitigated") === "challenge") {
      throw new Error(`Feed blocked by upstream Cloudflare challenge (HTTP ${response.status}); RSS content was not received`)
    }
    if (!response.ok) throw new Error(`Feed request failed: ${response.status}`)
    if (Number(response.headers.get("content-length")) > maxBytes) throw new Error("Feed exceeds size limit")
    if (!response.body) throw new Error("Feed response is empty")

    const headerCharset = extractCharset(response.headers.get("content-type"))
    reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) throw new Error("Feed exceeds size limit")
      chunks.push(value)
    }
    const merged = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) {
      merged.set(chunk, offset)
      offset += chunk.byteLength
    }
    const detectedCharset = headerCharset || extractXmlEncoding(merged)
    return decodeBuffer(merged, detectedCharset)
  } finally {
    await reader?.cancel().catch(() => {})
    clearTimeout(timer)
    signal?.removeEventListener("abort", abort)
    controller.abort()
  }
}
