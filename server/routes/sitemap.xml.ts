import { defineEventHandler, setResponseHeader } from "h3"
import { fixedColumnIds } from "@shared/metadata"

export default defineEventHandler((event) => {
  setResponseHeader(event, "Content-Type", "application/xml; charset=utf-8")
  setResponseHeader(event, "Cache-Control", "public, max-age=3600, s-maxage=86400")

  const baseUrl = "https://news.postsoma-2050.com"
  const today = new Date().toISOString().split("T")[0]

  let sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n`
  sitemap += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`

  // 1. Homepage
  sitemap += `  <url>\n`
  sitemap += `    <loc>${baseUrl}/</loc>\n`
  sitemap += `    <lastmod>${today}</lastmod>\n`
  sitemap += `    <changefreq>always</changefreq>\n`
  sitemap += `    <priority>1.0</priority>\n`
  sitemap += `  </url>\n`

  // 2. About & E-E-A-T Page (omit synthetic daily lastmod for static documentation routes)
  sitemap += `  <url>\n`
  sitemap += `    <loc>${baseUrl}/about</loc>\n`
  sitemap += `    <changefreq>weekly</changefreq>\n`
  sitemap += `    <priority>0.8</priority>\n`
  sitemap += `  </url>\n`

  // 2.5 Selah Reading Tools
  for (const path of ["/selah", "/selah/extensions", "/selah/guide"]) {
    sitemap += `  <url>\n`
    sitemap += `    <loc>${baseUrl}${path}</loc>\n`
    sitemap += `    <changefreq>weekly</changefreq>\n`
    sitemap += `    <priority>0.7</priority>\n`
    sitemap += `  </url>\n`
  }

  // 3. Fixed Column Pages (exclude client-localStorage-only focus column)
  for (const id of fixedColumnIds) {
    if (id === "focus") continue
    const priority = id === "hottest" || id === "realtime" ? "0.9" : "0.8"
    const changefreq = id === "hottest" || id === "realtime" ? "always" : "hourly"

    sitemap += `  <url>\n`
    sitemap += `    <loc>${baseUrl}/c/${id}</loc>\n`
    sitemap += `    <lastmod>${today}</lastmod>\n`
    sitemap += `    <changefreq>${changefreq}</changefreq>\n`
    sitemap += `    <priority>${priority}</priority>\n`
    sitemap += `  </url>\n`
  }

  sitemap += `</urlset>\n`
  return sitemap
})
