import process from "node:process"
import type { NewsItem } from "@shared/types"
import type { Database } from "db0"
import type { CacheInfo, CacheRow } from "../types"
import { initializeTable } from "./init"

export class Cache {
  private db
  constructor(db: Database) {
    this.db = db
  }

  async init() {
    await this.db.prepare(`
      CREATE TABLE IF NOT EXISTS cache (
        id TEXT PRIMARY KEY,
        updated INTEGER,
        data TEXT
      );
    `).run()
    logger.success(`init cache table`)
  }

  async set(key: string, value: NewsItem[]) {
    const now = Date.now()
    await this.db.prepare(`
      INSERT INTO cache (id, data, updated) VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        data = excluded.data,
        updated = excluded.updated
      WHERE cache.updated <= excluded.updated
    `).run(key, JSON.stringify(value), now)
    logger.debug?.(`set ${key} cache`)
    return now
  }

  async get(key: string): Promise<CacheInfo | undefined > {
    const row = (await this.db.prepare(`SELECT id, data, updated FROM cache WHERE id = ?`).get(key)) as CacheRow | undefined
    if (row) {
      try {
        const items = JSON.parse(row.data) as NewsItem[]
        logger.debug?.(`get ${key} cache`)
        return {
          id: row.id,
          updated: row.updated,
          items,
        }
      } catch (e) {
        logger.warn(`corrupt cache row for ${key}`, e)
      }
    }
  }

  async getEntire(keys: string[]): Promise<CacheInfo[]> {
    if (!keys.length) return []
    const rows: CacheRow[] = []
    // D1 accepts at most 100 bound parameters per statement.
    for (let offset = 0; offset < keys.length; offset += 80) {
      const batch = keys.slice(offset, offset + 80)
      const res = await this.db.prepare(`SELECT id, data, updated FROM cache WHERE id IN (${batch.map(() => "?").join(",")})`).all(...batch) as any
      rows.push(...(res.results ?? res) as CacheRow[])
    }

    /**
     * https://developers.cloudflare.com/d1/build-with-d1/d1-client-api/#return-object
     * cloudflare d1 .all() will return
     * {
     *   success: boolean
     *   meta:
     *   results:
     * }
     */
    if (rows?.length) {
      logger.debug?.(`get entire (${rows.length}) cache`)
      const result: CacheInfo[] = []
      for (const row of rows) {
        try {
          result.push({
            id: row.id,
            updated: row.updated,
            items: JSON.parse(row.data) as NewsItem[],
          })
        } catch (e) {
          logger.warn(`corrupt cache row in getEntire for ${row.id}`, e)
        }
      }
      return result
    } else {
      return []
    }
  }

  async getUpdatedTimes(keys: string[]): Promise<Map<string, number>> {
    const result = new Map<string, number>()
    if (!keys.length) return result
    for (let offset = 0; offset < keys.length; offset += 80) {
      const batch = keys.slice(offset, offset + 80)
      const res = await this.db.prepare(`SELECT id, updated FROM cache WHERE id IN (${batch.map(() => "?").join(",")})`).all(...batch) as any
      const rows = ((res?.results ?? res) as Array<{ id: string, updated: number }>) ?? []
      for (const row of rows) {
        if (typeof row.id === "string" && typeof row.updated === "number") {
          result.set(row.id, row.updated)
        }
      }
    }
    return result
  }

  async delete(key: string) {
    return await this.db.prepare(`DELETE FROM cache WHERE id = ?`).run(key)
  }
}

export async function getCacheTable() {
  try {
    const db = useDatabase()
    // logger.info("db: ", db.getInstance())
    if (process.env.ENABLE_CACHE === "false") return
    const cacheTable = new Cache(db)
    if (process.env.INIT_TABLE !== "false") await initializeTable(db, "cache", () => cacheTable.init())
    return cacheTable
  } catch (e) {
    logger.error("failed to init database ", e)
  }
}
