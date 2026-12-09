![](/public/og-image.png)

English | [简体中文](README.zh-CN.md) | [日本語](README.ja-JP.md)

> [!NOTE]
> **NewsHub** (`postsoma-2050`) is a fork of **NewsNow**, adding a database-backed `/admin` source manager (custom RSS / RSSHub / Buzzing feeds and static overrides), `/selah/*` companion reading extensions showcase, and GEO endpoints (`/llms.txt`, `/sitemap.xml`). Currently focused on Chinese & global tech/finance feeds.

**_Elegant reading of real-time and hottest news_**

## Features

- Clean, responsive reading interface across desktop and mobile
- Real-time trending and chronological news streams (`/c/news`, `/c/hottest`, `/c/realtime`, `/c/more`, `/c/focus`)
- Optional GitHub OAuth login (`HttpOnly` cookie session) with preference sync
- Shared D1/SQLite cache with adaptive cooldowns (2 min for fast financial wires, 5+ min for other sources; admin-only force refresh via `ADMIN_GITHUB_ID`)
- Dynamic RSS / RSSHub / Buzzing source management at `/admin`
- MCP server support on **Node.js / Docker** deployments (`POST /api/mcp`; Cloudflare Pages returns HTTP 501)

```json
{
  "mcpServers": {
    "newsnow": {
      "command": "npx",
      "args": [
        "-y",
        "newsnow-mcp-server"
      ],
      "env": {
        "BASE_URL": "https://news.postsoma-2050.com"
      }
    }
  }
}
```

## Deployment

### Database Requirement

Login is optional, **but a database and shared cache are required** (`ENABLE_CACHE` must not be `"false"`). Without a configured database (e.g., Vercel with `nitroOption.database = undefined`), source APIs return HTTP `503`.

Supported connectors: https://db0.unjs.io/connectors (**Cloudflare D1** and **SQLite** via `better-sqlite3` are supported out of the box).

### Cloudflare Pages Configuration

- Build command: `pnpm run build`
- Output directory: `dist/output/public`
- Apply D1 schema before first run: `wrangler d1 migrations apply NEWSNOW_DB` (see `migrations/0001_initial_schema.sql`), and keep `INIT_TABLE = "false"` in `wrangler.toml`.
- If `wrangler.toml` is missing or you are setting up your own fork, copy `example.wrangler.toml` to `wrangler.toml` and set your `database_id` and `database_name`.

### GitHub OAuth Setup (Optional)

1. [Create a GitHub App](https://github.com/settings/applications/new)
2. No special permissions required
3. Set callback URL to: `https://your-domain.com/api/oauth/github`
4. Obtain Client ID, Client Secret, and your **numeric** GitHub User ID (for `ADMIN_GITHUB_ID`)

### Environment Variables

Refer to `example.env.server`. For local development, copy it to `.env.server` and configure:

```env
# GitHub OAuth (optional; omit to disable login & /admin)
G_CLIENT_ID=
G_CLIENT_SECRET=
JWT_SECRET=
# Numeric GitHub user ID for /admin & force refresh (not username)
ADMIN_GITHUB_ID=

# Shared cron endpoint secret (/api/cron/realtime)
CRON_SECRET=

# Auto-initialize SQLite tables on startup (defaults to enabled unless set to "false")
INIT_TABLE=true
ENABLE_CACHE=true

# Set to true only behind a trusted reverse proxy (Node/Docker)
TRUST_PROXY=false

# Optional Product Hunt API token
PRODUCTHUNT_API_TOKEN=
```

### Docker Deployment

In the project root directory:

```sh
docker compose up --build
```

Configure environment variables in `docker-compose.yml` or `.env.server`.

## Development

> [!Note]
> Requires **Node.js >= 22.12.0** and **pnpm** (`pnpm@10.34.6`).

```sh
corepack enable
pnpm i
pnpm dev
```

Note on project conventions:
- Vite (`unimport`) and Nitro auto-import React hooks, Jotai atoms, `clsx` (aliased as `$`), `src/hooks/*`, `src/utils/*`, `src/atoms/*`, `shared/*`, and `server/utils/*` (see `imports.app.d.ts` generated during `dev`/`build`).
- `pnpm typecheck` requires generated declarations from `pnpm build` (or `pnpm dev`).
- `pnpm build:assets` generates OG images and PWA icons (requires Playwright Chromium or local Chrome and Python 3 with Pillow).

### Adding Data Sources

Refer to `shared/pre-sources.ts` and `server/sources/`. See [CONTRIBUTING.md](CONTRIBUTING.md) for step-by-step instructions.

## License

[MIT](./LICENSE) © ourongxing / postsoma-2050
