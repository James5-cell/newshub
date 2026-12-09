import process from "node:process"
import type { Database } from "db0"
import { initializeTable } from "./init"

export interface CustomSource {
  id: string
  name: string
  subdomain?: string
  provider: string // 'rss' | 'buzzing' | 'rsshub'
  feed_url: string
  type: string
  column_id: string
  color: string
  is_active: number
  interval_ms: number
  home_url: string
  created_at: number
  updated_at: number
  is_mainstream_media: number
  priority_weight: number
  tags: string // JSON array string
  badge_label: string // optional display label for card badge
}

async function getExistingColumns(db: Database, table: string): Promise<Set<string>> {
  const res = await db.prepare(`PRAGMA table_info(${table});`).all() as any
  const rows = ((res?.results ?? res) as Array<{ name?: string }>) ?? []
  return new Set(rows.map(r => r.name).filter((n): n is string => Boolean(n)))
}

async function ensureColumns(
  db: Database,
  table: string,
  existing: Set<string>,
  columns: ReadonlyArray<[string, string]>,
): Promise<Set<string>> {
  const added = new Set<string>()
  for (const [col, def] of columns) {
    if (existing.has(col)) continue
    try {
      await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${def};`).run()
      added.add(col)
    } catch (error) {
      if (!/duplicate column/i.test(String(error))) throw error
    }
  }
  return added
}

function extractRows<T>(res: any): T[] {
  return ((res?.results ?? res) as T[]) ?? []
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size))
  }
  return chunks
}

const UPDATABLE_CUSTOM_SOURCE_FIELDS = [
  "name",
  "subdomain",
  "provider",
  "feed_url",
  "type",
  "column_id",
  "color",
  "is_active",
  "interval_ms",
  "home_url",
  "is_mainstream_media",
  "priority_weight",
  "tags",
  "badge_label",
] as const

const OVERRIDE_BULK_CHUNK_SIZE = 20

async function bulkUpsertOverrideFlag(
  db: Database,
  sourceIds: string[],
  column: "is_hidden" | "is_deleted",
  value: number,
) {
  if (!sourceIds.length) return
  const now = Date.now()
  for (const chunk of chunkArray(sourceIds, OVERRIDE_BULK_CHUNK_SIZE)) {
    const placeholders = chunk.map(() => "(?, ?, ?, ?)").join(", ")
    const params = chunk.flatMap(id => [id, value, now, now])
    await db.prepare(`
      INSERT INTO source_overrides (source_id, ${column}, created_at, updated_at)
      VALUES ${placeholders}
      ON CONFLICT(source_id) DO UPDATE SET
        ${column} = excluded.${column},
        updated_at = excluded.updated_at
    `).run(...params)
  }
}

export class CustomSourceTable {
  private db
  constructor(db: Database) {
    this.db = db
  }

  async init() {
    await this.db.prepare(`
      CREATE TABLE IF NOT EXISTS custom_sources (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        subdomain TEXT NOT NULL,
        type TEXT DEFAULT '',
        column_id TEXT DEFAULT 'world',
        color TEXT DEFAULT 'blue',
        is_active INTEGER DEFAULT 1,
        interval_ms INTEGER DEFAULT 600000,
        home_url TEXT DEFAULT '',
        created_at INTEGER,
        updated_at INTEGER
      );
    `).run()

    const existingCols = await getExistingColumns(this.db, "custom_sources")
    const addedCols = await ensureColumns(this.db, "custom_sources", existingCols, [
      ["is_mainstream_media", "INTEGER DEFAULT 0"],
      ["priority_weight", "INTEGER DEFAULT 0"],
      ["tags", "TEXT DEFAULT '[]'"],
      ["badge_label", "TEXT DEFAULT ''"],
      ["provider", "TEXT DEFAULT 'rss'"],
      ["feed_url", "TEXT DEFAULT ''"],
    ])

    // Migrate legacy Buzzing rows only when provider/feed_url columns were just added.
    if (addedCols.has("provider") || addedCols.has("feed_url")) {
      try {
        await this.db.prepare(`
          UPDATE custom_sources
          SET provider = 'buzzing',
              feed_url = 'https://' || subdomain || '.buzzing.cc/feed.json'
          WHERE (provider = 'rss' OR provider IS NULL) AND feed_url = '' AND subdomain != '';
        `).run()
      } catch (err) {
        logger.error("Failed to migrate custom_sources feed_url/provider values", err)
      }
    }

    logger.success(`init/migrate custom_sources table`)
  }

  async getAll(): Promise<CustomSource[]> {
    const res = await this.db.prepare(
      `SELECT * FROM custom_sources ORDER BY created_at DESC`,
    ).all()
    return extractRows<CustomSource>(res)
  }

  async getActive(): Promise<CustomSource[]> {
    const res = await this.db.prepare(
      `SELECT * FROM custom_sources WHERE is_active = 1 ORDER BY created_at DESC`,
    ).all()
    return extractRows<CustomSource>(res)
  }

  async getById(id: string): Promise<CustomSource | undefined> {
    return (await this.db.prepare(
      `SELECT * FROM custom_sources WHERE id = ?`,
    ).get(id)) as CustomSource | undefined
  }

  async create(source: Omit<CustomSource, "created_at" | "updated_at">) {
    const now = Date.now()
    await this.db.prepare(
      `INSERT INTO custom_sources (id, name, subdomain, provider, feed_url, type, column_id, color, is_active, interval_ms, home_url, is_mainstream_media, priority_weight, tags, badge_label, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      source.id,
      source.name,
      source.subdomain || "",
      source.provider || "rss",
      source.feed_url || "",
      source.type || "",
      source.column_id || "world",
      source.color || "blue",
      source.is_active ?? 1,
      source.interval_ms || 600000,
      source.home_url || "",
      source.is_mainstream_media ?? 0,
      source.priority_weight ?? 0,
      source.tags || "[]",
      source.badge_label || "",
      now,
      now,
    )
    logger.success(`created custom source: ${source.id}`)
  }

  async update(id: string, source: Partial<Omit<CustomSource, "id" | "created_at" | "updated_at">>) {
    const fields: string[] = []
    const values: any[] = []

    for (const key of UPDATABLE_CUSTOM_SOURCE_FIELDS) {
      if (source[key] !== undefined) {
        fields.push(`${key} = ?`)
        values.push(source[key])
      }
    }

    if (fields.length === 0) return

    fields.push("updated_at = ?")
    values.push(Date.now(), id)

    const state = await this.db.prepare(
      `UPDATE custom_sources SET ${fields.join(", ")} WHERE id = ?`,
    ).run(...values)
    if (state && state.success === false) throw new Error(`update custom source ${id} failed`)
    logger.success(`updated custom source: ${id}`)
  }

  async delete(id: string) {
    const state = await this.db.prepare(
      `DELETE FROM custom_sources WHERE id = ?`,
    ).run(id)
    if (state && state.success === false) throw new Error(`delete custom source ${id} failed`)
    logger.success(`deleted custom source: ${id}`)
  }
}

export async function getCustomSourceTable() {
  try {
    const db = useDatabase()
    const table = new CustomSourceTable(db)
    if (process.env.INIT_TABLE !== "false") await initializeTable(db, "custom-sources", () => table.init())
    return table
  } catch (e) {
    logger.error("failed to init custom_sources table", e)
  }
}

export interface SourceOverride {
  source_id: string
  is_hidden: number
  created_at: number
  updated_at: number
  is_mainstream_media: number
  priority_weight: number
  tags?: string // JSON array string
  badge_label?: string
  is_deleted?: number
}

export class SourceOverrideTable {
  private db
  constructor(db: Database) {
    this.db = db
  }

  async init() {
    await this.db.prepare(`
      CREATE TABLE IF NOT EXISTS source_overrides (
        source_id TEXT PRIMARY KEY,
        is_hidden INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER,
        updated_at INTEGER
      );
    `).run()

    const existingCols = await getExistingColumns(this.db, "source_overrides")
    await ensureColumns(this.db, "source_overrides", existingCols, [
      ["is_mainstream_media", "INTEGER DEFAULT -1"],
      ["priority_weight", "INTEGER DEFAULT 0"],
      ["tags", "TEXT DEFAULT NULL"],
      ["badge_label", "TEXT DEFAULT NULL"],
      ["is_deleted", "INTEGER DEFAULT 0"],
    ])

    logger.success(`init/migrate source_overrides table`)
  }

  async getAll(): Promise<SourceOverride[]> {
    const res = await this.db.prepare(
      `SELECT * FROM source_overrides ORDER BY updated_at DESC`,
    ).all()
    return extractRows<SourceOverride>(res)
  }

  async getHidden(): Promise<string[]> {
    const res = await this.db.prepare(
      `SELECT source_id FROM source_overrides WHERE is_hidden = 1 OR is_deleted = 1`,
    ).all()
    return extractRows<{ source_id: string }>(res).map(r => r.source_id)
  }

  async setDeleted(source_id: string, is_deleted: number) {
    const now = Date.now()
    await this.db.prepare(`
      INSERT INTO source_overrides (source_id, is_hidden, is_deleted, created_at, updated_at)
      VALUES (?, 0, ?, ?, ?)
      ON CONFLICT(source_id) DO UPDATE SET
        is_deleted = excluded.is_deleted,
        updated_at = excluded.updated_at
    `).run(source_id, is_deleted, now, now)
    logger.success(`setDeleted source override: ${source_id} (deleted: ${is_deleted})`)
  }

  async setHiddenBulk(source_ids: string[], is_hidden: number) {
    await bulkUpsertOverrideFlag(this.db, source_ids, "is_hidden", is_hidden)
    logger.success(`bulk setHidden source overrides for ${source_ids.length} items (hidden: ${is_hidden})`)
  }

  async setDeletedBulk(source_ids: string[], is_deleted: number) {
    await bulkUpsertOverrideFlag(this.db, source_ids, "is_deleted", is_deleted)
    logger.success(`bulk setDeleted source overrides for ${source_ids.length} items (deleted: ${is_deleted})`)
  }

  async upsert(source_id: string, is_hidden: number, traits?: { is_mainstream_media?: number, priority_weight?: number, tags?: string | null, badge_label?: string | null }) {
    const now = Date.now()
    const updateSets = ["is_hidden = excluded.is_hidden", "updated_at = excluded.updated_at"]
    if (traits?.is_mainstream_media !== undefined) updateSets.push("is_mainstream_media = excluded.is_mainstream_media")
    if (traits?.priority_weight !== undefined) updateSets.push("priority_weight = excluded.priority_weight")
    if (traits?.tags !== undefined) updateSets.push("tags = excluded.tags")
    if (traits?.badge_label !== undefined) updateSets.push("badge_label = excluded.badge_label")

    await this.db.prepare(`
      INSERT INTO source_overrides (source_id, is_hidden, is_mainstream_media, priority_weight, tags, badge_label, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(source_id) DO UPDATE SET
        ${updateSets.join(",\n        ")}
    `).run(
      source_id,
      is_hidden,
      traits?.is_mainstream_media ?? -1,
      traits?.priority_weight ?? 0,
      traits?.tags ?? null,
      traits?.badge_label ?? null,
      now,
      now,
    )

    logger.success(`upserted source override: ${source_id} (hidden: ${is_hidden})`)
  }
}

export async function getOverrideTable() {
  try {
    const db = useDatabase()
    const table = new SourceOverrideTable(db)
    if (process.env.INIT_TABLE !== "false") await initializeTable(db, "source-overrides", () => table.init())
    return table
  } catch (e) {
    logger.error("failed to init source_overrides table", e)
  }
}
