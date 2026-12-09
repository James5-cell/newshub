import process from "node:process"
import type { Database } from "db0"
import { initializeTable } from "./init"

export class RefreshControl {
  constructor(private db: Database) {}

  async init() {
    await this.db.prepare(`CREATE TABLE IF NOT EXISTS source_refresh_locks (
      id TEXT PRIMARY KEY, token TEXT NOT NULL, expires_at INTEGER NOT NULL
    )`).run()
    await this.db.prepare(`CREATE TABLE IF NOT EXISTS public_refresh_limits (
      id TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at INTEGER NOT NULL
    )`).run()
    await this.db.prepare(`CREATE INDEX IF NOT EXISTS public_refresh_expiry
      ON public_refresh_limits (reset_at)`).run()
  }

  async acquire(id: string, token: string, now: number, leaseMs: number): Promise<boolean> {
    const row = await this.db.prepare(`
      INSERT INTO source_refresh_locks (id, token, expires_at) VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET token = excluded.token, expires_at = excluded.expires_at
      WHERE source_refresh_locks.expires_at <= ?
      RETURNING token
    `).get(id, token, now + leaseMs, now) as { token: string } | undefined
    return row?.token === token
  }

  async release(id: string, token: string) {
    await this.db.prepare(`DELETE FROM source_refresh_locks WHERE id = ? AND token = ?`).run(id, token)
  }

  async pruneExpired(now = Date.now()) {
    await this.db.prepare(`DELETE FROM public_refresh_limits WHERE reset_at <= ?`).run(now)
  }

  async consume(id: string, now: number, limit: number, windowMs: number) {
    // Probabilistic pruning avoids a write-amplifying DELETE on every request.
    if (Math.random() < 0.02) {
      await this.pruneExpired(now).catch((err) => {
        logger.warn?.("Failed to prune expired public refresh limits", err)
      })
    }
    const attemptUpsert = () => this.db.prepare(`
      INSERT INTO public_refresh_limits (id, count, reset_at) VALUES (?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET
        count = CASE WHEN public_refresh_limits.reset_at <= ? THEN 1 ELSE public_refresh_limits.count + 1 END,
        reset_at = CASE WHEN public_refresh_limits.reset_at <= ? THEN excluded.reset_at ELSE public_refresh_limits.reset_at END
      WHERE public_refresh_limits.reset_at <= ? OR public_refresh_limits.count < ?
      RETURNING count, reset_at
    `).get(id, now + windowMs, now, now, now, limit) as Promise<{ count: number, reset_at: number } | undefined>

    const row = await attemptUpsert()
    if (row) return { allowed: true, count: row.count, limit, resetAt: row.reset_at }
    const existing = await this.db.prepare(`SELECT count, reset_at FROM public_refresh_limits WHERE id = ?`).get(id) as { count: number, reset_at: number } | undefined
    if (!existing || existing.reset_at <= now) {
      // Retry once if the window expired or row disappeared between UPSERT and fallback SELECT.
      const retried = await attemptUpsert()
      if (retried) return { allowed: true, count: retried.count, limit, resetAt: retried.reset_at }
      const refreshed = await this.db.prepare(`SELECT count, reset_at FROM public_refresh_limits WHERE id = ?`).get(id) as { count: number, reset_at: number } | undefined
      if (refreshed) return { allowed: false, count: refreshed.count, limit, resetAt: refreshed.reset_at }
      return { allowed: true, count: 1, limit, resetAt: now + windowMs }
    }
    return { allowed: false, count: existing.count, limit, resetAt: existing.reset_at }
  }
}

export async function getRefreshControl() {
  const db = useDatabase()
  const control = new RefreshControl(db)
  if (process.env.INIT_TABLE !== "false") {
    await initializeTable(db, "refresh-control", () => control.init())
  }
  return control
}
