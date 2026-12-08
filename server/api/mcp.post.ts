import process from "node:process"
import { createError, defineEventHandler, readBody, setHeader } from "h3"
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js"
import { getServer } from "#/mcp/server"
import { consumePublicLimit } from "#/utils/public-limit"

export default defineEventHandler(async (event) => {
  if (process.env.CF_PAGES || "WebSocketPair" in globalThis) {
    throw createError({
      statusCode: 501,
      message: "MCP endpoint is not supported on Cloudflare Workers/Pages; use /api/s or /llms.txt instead.",
    })
  }

  const quota = await consumePublicLimit(event, "mcp", 30, 60_000)
  if (!quota.allowed) {
    setHeader(event, "Retry-After", Math.max(1, Math.ceil((quota.resetAt - Date.now()) / 1000)))
    throw createError({ statusCode: 429, message: "MCP requests are too frequent" })
  }

  const req = event.node.req
  const res = event.node.res
  const server = getServer()
  try {
    const transport: StreamableHTTPServerTransport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined })
    transport.onerror = console.error.bind(console)
    await server.connect(transport)
    res.on("close", () => {
      transport.close()
      server.close()
    })
    await transport.handleRequest(req, res, await readBody(event))
    event._handled = true
  } catch (e) {
    console.error(e)
    if (res.headersSent) return
    return {
      jsonrpc: "2.0",
      error: {
        code: -32603,
        message: "Internal server error",
      },
      id: null,
    }
  }
})
