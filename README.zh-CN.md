![](/public/og-image.png)

[English](./README.md) | 简体中文 | [日本語](README.ja-JP.md)

***优雅地阅读实时热门新闻***

> [!NOTE]
> **NewsHub**（`postsoma-2050`）基于 **NewsNow** 分叉演进，新增了数据库驱动的 `/admin` 来源管理后台（支持自定义 RSS / RSSHub / Buzzing 订阅与静态源覆写）、`/selah/*` 阅读扩展套件展示页及 GEO 索引端点（`/llms.txt`、`/sitemap.xml`）。

## 功能特性
- 优雅的阅读界面设计，支持桌面端与移动端响应式阅读
- 游客无需登录即可刷新，所有读者共享 D1/SQLite 缓存和来源更新间隔
- 根据内容源更新频率调整抓取间隔（核心即时快讯最快 2 分钟，其余来源至少 5 分钟），避免重复抓取
- 支持 GitHub OAuth 登录（`HttpOnly` Cookie 会话）及个人关注列表跨端同步
- 支持 `/admin` 后台管理动态订阅与静态源显隐/权重
- Node.js / Docker 部署支持 MCP server（`POST /api/mcp`；Cloudflare Pages 环境返回 HTTP 501）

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

## 部署指南

### 基础部署
登录是可选功能，**但新闻读取与游客刷新必须启用共享缓存并配置数据库**（`ENABLE_CACHE` 不得设为 `false`）；Cloudflare Pages 使用 D1，Vercel 需自行配置受支持的数据库（否则接口返回 HTTP `503`）：
1. Fork 本仓库
2. 导入至目标平台

### Cloudflare Pages 配置
- 构建命令：`pnpm run build`
- 输出目录：`dist/output/public`
- 首次部署前请先执行 D1 迁移：`wrangler d1 migrations apply NEWSNOW_DB`（SQL 位于 `migrations/0001_initial_schema.sql`），并在 `wrangler.toml` 保持 `INIT_TABLE = "false"`，避免冷启动执行 DDL。

### GitHub OAuth 配置（可选）
1. [创建 GitHub App](https://github.com/settings/applications/new)
2. 无需特殊权限
3. 回调 URL 设置为：`https://your-domain.com/api/oauth/github`（替换 your-domain 为实际域名）
4. 获取 Client ID、Client Secret，以及管理员的 **数字** GitHub User ID（填至 `ADMIN_GITHUB_ID`）

### 环境变量配置
参考 `example.env.server` 文件，本地运行时复制为 `.env.server` 并填写以下配置：

```env
# GitHub Client ID / Secret（留空则关闭登录与 /admin）
G_CLIENT_ID=
G_CLIENT_SECRET=
JWT_SECRET=
# 管理员的数字 GitHub ID（非用户名）
ADMIN_GITHUB_ID=
# 独立 Cron 调度接口密钥 (/api/cron/realtime)
CRON_SECRET=
# 是否在启动时自动建表（默认开启，除非显式设为 "false"）
INIT_TABLE=true
# 是否启用共享缓存
ENABLE_CACHE=true
# 仅在 Node/Docker 位于可信反向代理后时设为 true
TRUST_PROXY=false
# 可选 Product Hunt Token
PRODUCTHUNT_API_TOKEN=
```

### 数据库支持
本项目主推 Cloudflare Pages（D1）以及 Docker（SQLite）部署，其他支持的数据库可查看 https://db0.unjs.io/connectors 。

1. 在 Cloudflare 控制面板创建 D1 数据库
2. 在 `wrangler.toml` 中配置 `database_id` 和 `database_name`
3. 若从零部署个人分支，可将 `example.wrangler.toml` 复制为 `wrangler.toml` 并修改配置
4. 执行 `migrations/0001_initial_schema.sql` 后部署生效

### 低流量运行模式

- 普通刷新不要求 GitHub 登录，也不会绕过来源冷却时间。核心快讯源（金十、华尔街见闻快讯、财联社电报、格隆汇快讯）冷却为 2 分钟，其他来源至少 5 分钟并保留更长间隔；配置集中在 `shared/refresh-policy.ts`。
- 同一 IP 每分钟最多 3 次批量刷新操作，计数与来源更新锁存于数据库，多个 Cloudflare 实例共享。数据库不可用时返回 `503`。
- 批量刷新每次最多抓取 3 个到期来源，健康源按逾期比例优先调度，避免失效源饿死正常源。
- 页面可见且联网时，每 1 分钟检查一次（同源多标签页通过 Web Locks + `BroadcastChannel` 共享轮询结果）；固定栏目优先走边缘可缓存的 `GET /api/s/column/:column`。
- 失败后保留旧内容并显示真实更新时间，至少等待 5 分钟再重试。
- 全站更新和绕过冷却的 `force: true` 仅允许 `ADMIN_GITHUB_ID` 对应的管理员；Cloudflare 上需分批操作，每批最多 3 个来源。

### Docker 部署
在项目根目录运行：
```bash
docker compose up --build
```
可通过 `docker-compose.yml` 或 `.env.server` 配置环境变量。

## 开发
> [!Note]
> 需要 **Node.js >= 22.12.0** 与 **pnpm**（`pnpm@10.34.6`）。

```bash
corepack enable
pnpm i
pnpm dev
```

开发约定说明：
- Vite（`unimport`）与 Nitro 会自动导入 React hooks、Jotai atoms、`clsx`（别名为 `$`）、`src/hooks/*`、`src/utils/*`、`src/atoms/*`、`shared/*` 与 `server/utils/*`，声明生成于 `imports.app.d.ts`。
- 首次运行 `pnpm typecheck` 前需先执行一次 `pnpm build` 或 `pnpm dev` 生成自动导入类型声明。
- 添加内置数据源请关注 `shared/pre-sources.ts` 和 `server/sources/`，详情参考 [CONTRIBUTING.md](CONTRIBUTING.md)。

## License

[MIT](./LICENSE) © ourongxing / postsoma-2050
