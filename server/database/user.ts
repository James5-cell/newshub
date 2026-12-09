import type { Database } from "db0"
import type { UserInfo } from "#/types"

export class UserTable {
  private db
  constructor(db: Database) {
    this.db = db
  }

  async init() {
    await this.db.prepare(`
      CREATE TABLE IF NOT EXISTS user (
        id TEXT PRIMARY KEY,
        email TEXT,
        data TEXT,
        type TEXT,
        created INTEGER,
        updated INTEGER
      );
    `).run()
    logger.success(`init user table`)
  }

  async addUser(id: string, email: string, type: "github") {
    const now = Date.now()
    await this.db.prepare(`
      INSERT INTO user (id, email, data, type, created, updated)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        email = excluded.email,
        updated = excluded.updated
      WHERE user.email != excluded.email AND user.type = excluded.type
    `).run(id, email, "", type, now, now)
    logger.success(`upsert user ${id}`)
  }

  async getUser(id: string) {
    return (await this.db.prepare(`SELECT id, email, data, type, created, updated FROM user WHERE id = ?`).get(id)) as UserInfo
  }

  async setData(key: string, value: string, updatedTime = Date.now()) {
    await this.db.prepare(
      `UPDATE user SET data = ?, updated = ?
       WHERE id = ? AND (data IS NULL OR data = '' OR updated IS NULL OR updated < ?)`,
    ).run(value, updatedTime, key, updatedTime)
    // A duplicate or older upload changes zero rows. Return the winning snapshot.
    const row = await this.getData(key)
    if (!row.data || row.updated < updatedTime) throw new Error(`set user ${key} data failed`)
    return row
  }

  async getData(id: string) {
    const row: any = await this.db.prepare(`SELECT data, updated FROM user WHERE id = ?`).get(id)
    if (!row) throw new Error(`user ${id} not found`)
    logger.success(`get ${id} data`)
    return row as {
      data: string
      updated: number
    }
  }

  async deleteUser(key: string) {
    const state = await this.db.prepare(`DELETE FROM user WHERE id = ?`).run(key)
    if (state && state.success === false) throw new Error(`delete user ${key} failed`)
    logger.success(`delete user ${key}`)
  }
}
