import process from "node:process"
import { createError, defineEventHandler, getHeader, readBody, setHeader } from "h3"
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js"
import { getServer } from "#/mcp/server"
import { consumePublicLimit } from "#/utils/public-limit"

const MAX_MCP_BODY_BYTES = 32 * 1024

export default defineEventHandler(async (event) => {
  if (process.env.CF_PAGES || "WebSocketPair" in globalThis) {
    throw createError({
      statusCode: 501,
      message: "MCP endpoint is not supported on Cloudflare Workers/Pages; use /api/s or /llms.txt instead.",
    })
  }

  const contentLength = Number(getHeader(event, "content-length") || 0)
  if (Number.isFinite(contentLength) && contentLength > MAX_MCP_BODY_BYTES) {
    throw createError({ statusCode: 413, message: "MCP request body too large" })
  }

  const quota = await consumePublicLimit(event, "mcp", 30, 60_000)
  if (!quota.allowed) {
    setHeader(event, "Retry-After", Math.max(1, Math.ceil((quota.resetAt - Date.now()) / 1000)))
    throw createError({ statusCode: 429, message: "MCP requests are too frequent" })
  }

  const req = event.node.req
  const res = event.node.res
  const server = getServer(async () => {
    const refreshQuota = await consumePublicLimit(event, "mcp-refresh", 10, 60_000)
    if (!refreshQuota.allowed) {
      throw createError({ statusCode: 429, message: "MCP source refresh requests are too frequent" })
    }
  })
  let transport: StreamableHTTPServerTransport | undefined
  try {
    transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined })
    transport.onerror = err => logger.error("MCP transport error:", err)
    await server.connect(transport)
    res.on("close", () => {
      transport?.close()
      server.close()
    })
    await transport.handleRequest(req, res, await readBody(event))
    event._handled = true
  } catch (e: any) {
    transport?.close()
    server.close()
    logger.error("MCP handler error:", e)
    if (res.headersSent) return
    return {
      jsonrpc: "2.0",
      error: {
        code: -32603,
        message: e?.statusCode === 429 ? e.message : "Internal server error",
      },
      id: null,
    }
  }
})
