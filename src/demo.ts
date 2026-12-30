import { PGlite, type PGliteInterface } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { migrate, seedDemo, type Database, type Session } from './db.ts'

// Dev only. The hosted server never imports the embedded Postgres engine.
export async function createDemo(): Promise<Database> {
  const pg = new PGlite({ extensions: { vector } })
  function session(client: Pick<PGliteInterface, 'query' | 'exec'>): Session {
    return {
      async query<T extends object>(sql: string, params?: unknown[]) {
        return (await client.query<T>(sql, params)).rows
      },
      async exec(sql) { await client.exec(sql) },
    }
  }
  const db: Database = {
    ...session(pg),
    transaction: action => pg.transaction(tx => action(session(tx))),
    close: () => pg.close(),
  }
  await migrate(db)
  await seedDemo(db)
  return db
}
