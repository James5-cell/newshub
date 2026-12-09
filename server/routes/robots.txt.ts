import { defineEventHandler, setResponseHeader } from "h3"

export default defineEventHandler((event) => {
  setResponseHeader(event, "Content-Type", "text/plain; charset=utf-8")
  setResponseHeader(event, "Cache-Control", "public, max-age=3600, s-maxage=86400")
  return `# robots.txt for NewsHub
# Optimized for Search Engine Optimization (SEO) & Generative Engine Optimization (GEO)

User-agent: *
Allow: /
Disallow: /admin
Disallow: /api

# Main AI & LLM Search Engine Crawlers (Explicitly Allowed for GEO)
User-agent: GPTBot
Allow: /
Disallow: /admin
Disallow: /api

User-agent: PerplexityBot
Allow: /
Disallow: /admin
Disallow: /api

User-agent: ClaudeBot
Allow: /
Disallow: /admin
Disallow: /api

User-agent: anthropic-ai
Allow: /
Disallow: /admin
Disallow: /api

User-agent: Applebot-Extended
Allow: /
Disallow: /admin
Disallow: /api

User-agent: Google-Extended
Allow: /
Disallow: /admin
Disallow: /api

User-agent: Amazonbot
Allow: /
Disallow: /admin
Disallow: /api

User-agent: Bytespider
Allow: /
Disallow: /admin
Disallow: /api

User-agent: CCBot
Allow: /
Disallow: /admin
Disallow: /api

User-agent: Diffbot
Allow: /
Disallow: /admin
Disallow: /api

User-agent: OAI-SearchBot
Allow: /
Disallow: /admin
Disallow: /api

User-agent: ChatGPT-User
Allow: /
Disallow: /admin
Disallow: /api

User-agent: Perplexity-User
Allow: /
Disallow: /admin
Disallow: /api

User-agent: Claude-Web
Allow: /
Disallow: /admin
Disallow: /api

User-agent: meta-externalagent
Allow: /
Disallow: /admin
Disallow: /api

User-agent: cohere-ai
Allow: /
Disallow: /admin
Disallow: /api

User-agent: DuckAssistBot
Allow: /
Disallow: /admin
Disallow: /api

# Sitemap Reference
Sitemap: https://news.postsoma-2050.com/sitemap.xml
`
})
