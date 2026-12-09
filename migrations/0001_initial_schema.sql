-- Initial D1 schema for NewsHub (applied via `wrangler d1 migrations apply`).
-- Production Cloudflare Pages sets INIT_TABLE="false" to avoid cold-start DDL overhead.

CREATE TABLE IF NOT EXISTS cache (
  id TEXT PRIMARY KEY,
  updated INTEGER,
  data TEXT
);

CREATE TABLE IF NOT EXISTS user (
  id TEXT PRIMARY KEY,
  email TEXT,
  data TEXT,
  type TEXT,
  created INTEGER,
  updated INTEGER
);

CREATE TABLE IF NOT EXISTS custom_sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subdomain TEXT NOT NULL,
  provider TEXT DEFAULT 'rss',
  feed_url TEXT DEFAULT '',
  type TEXT DEFAULT '',
  column_id TEXT DEFAULT 'world',
  color TEXT DEFAULT 'blue',
  is_active INTEGER DEFAULT 1,
  interval_ms INTEGER DEFAULT 600000,
  home_url TEXT DEFAULT '',
  is_mainstream_media INTEGER DEFAULT 0,
  priority_weight INTEGER DEFAULT 0,
  tags TEXT DEFAULT '[]',
  badge_label TEXT DEFAULT '',
  created_at INTEGER,
  updated_at INTEGER
);

CREATE TABLE IF NOT EXISTS source_overrides (
  source_id TEXT PRIMARY KEY,
  is_hidden INTEGER NOT NULL DEFAULT 0,
  is_mainstream_media INTEGER DEFAULT -1,
  priority_weight INTEGER DEFAULT 0,
  tags TEXT DEFAULT NULL,
  badge_label TEXT DEFAULT NULL,
  is_deleted INTEGER DEFAULT 0,
  created_at INTEGER,
  updated_at INTEGER
);

CREATE TABLE IF NOT EXISTS source_status (
  id TEXT PRIMARY KEY,
  last_attempt_at INTEGER,
  last_success_at INTEGER,
  status TEXT DEFAULT 'unknown',
  error_message TEXT
);

CREATE TABLE IF NOT EXISTS user_refresh_limits (
  user_id TEXT PRIMARY KEY,
  count INTEGER DEFAULT 0,
  reset_at INTEGER
);

CREATE TABLE IF NOT EXISTS source_refresh_locks (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS public_refresh_limits (
  id TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS public_refresh_expiry ON public_refresh_limits (reset_at);
