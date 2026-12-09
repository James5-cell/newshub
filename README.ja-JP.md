![](/public/og-image.png)

[English](./README.md) | [简体中文](README.zh-CN.md) | 日本語

> [!NOTE]
> **NewsHub**（`postsoma-2050`）は **NewsNow** のフォークであり、データベース連携の `/admin` ソース管理、`/selah/*` 拡張機能ガイド、および GEO インデックス（`/llms.txt`、`/sitemap.xml`）を追加しています。

***リアルタイムで最新のニュースをエレガントに読む***

## 機能
- デスクトップ・モバイル対応のクリーンな読書 UI
- リアルタイムおよびトレンドニュースの集約（`/c/news`, `/c/hottest`, `/c/realtime`, `/c/more`, `/c/focus`）
- GitHub OAuth ログイン（`HttpOnly` Cookie セッション）と設定同期
- 共有 D1 / SQLite キャッシュと適応型クールダウン（速報系 2 分、その他 5 分以上；`force: true` は `ADMIN_GITHUB_ID` 管理者のみ）
- **Node.js / Docker** 環境での MCP サーバー対応（`POST /api/mcp`。Cloudflare Pages では HTTP 501 を返却）

## デプロイ

### データベース要件
ログインは任意ですが、**共有キャッシュとデータベースの設定が必須**です（`ENABLE_CACHE` を `"false"` にしないでください）。データベース未設定の場合（例：Vercel 初期状態）、API は HTTP `503` を返します。

### Cloudflare Pages 設定
- ビルドコマンド：`pnpm run build`
- 出力ディレクトリ：`dist/output/public`
- 初回デプロイ前に `migrations/0001_initial_schema.sql` を D1 に適用し、`wrangler.toml` で `INIT_TABLE = "false"` を設定してください。
- `wrangler.toml` が無い場合は `example.wrangler.toml` をコピーして `database_id` と `database_name` を設定してください。

### 環境変数
`example.env.server` を参照し、ローカル実行時は `.env.server` として保存してください：

```env
G_CLIENT_ID=
G_CLIENT_SECRET=
JWT_SECRET=
# 管理者用 GitHub 数値ユーザー ID
ADMIN_GITHUB_ID=
CRON_SECRET=
INIT_TABLE=true
ENABLE_CACHE=true
TRUST_PROXY=false
PRODUCTHUNT_API_TOKEN=
```

### Docker デプロイ
```sh
docker compose up --build
```

## 開発
> [!TIP]
> **Node.js >= 22.12.0** および **pnpm** が必要です。

```sh
corepack enable
pnpm i
pnpm dev
```

### データソースの追加
`shared/pre-sources.ts` と `server/sources/` を参照してください（詳細は [CONTRIBUTING.md](CONTRIBUTING.md)）。

## ライセンス
[MIT](./LICENSE) © ourongxing / postsoma-2050
