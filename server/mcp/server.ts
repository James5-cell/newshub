import { z } from "zod"
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js"
import { sanitizeHttpUrl } from "@shared/url"
import packageJSON from "../../package.json"
import { description } from "./desc.js"
import { refreshSource } from "#/utils/refresh"

export function getServer(beforeRefresh?: () => Promise<void>) {
  const server = new McpServer(
    {
      name: "NewsHub",
      version: packageJSON.version,
    },
    { capabilities: { logging: {} } },
  )

  server.tool(
    "get_hotest_latest_news",
    `get hotest or latest news from source by {id}, return {count: 10} news.`,
    {
      id: z.string().min(1).max(120).describe(`source id. e.g. ${description}`),
      count: z.any().default(10).describe("count of news to return."),
    },
    async ({ id, count }): Promise<CallToolResult> => {
      let n = Number(count)
      if (!Number.isFinite(n) || n < 1) {
        n = 10
      }
      n = Math.min(Math.floor(n), 30)

      const res = await refreshSource(id, { beforeRefresh })
      return {
        content: res.items.slice(0, n).flatMap((item) => {
          const safeUrl = sanitizeHttpUrl(item.url)
          if (!safeUrl) return []
          return [{
            text: `[${item.title}](${safeUrl})`,
            type: "text" as const,
          }]
        }),
      }
    },
  )

  server.server.onerror = err => logger.error("MCP server error:", err)

  return server
}
