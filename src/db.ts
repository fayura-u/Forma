import { readFile, readdir } from 'node:fs/promises'
import { Pool } from 'pg'

export interface Session {
  query<T extends object = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
  exec(sql: string): Promise<void>
}

export interface Database extends Session {
  transaction<T>(action: (session: Session) => Promise<T>): Promise<T>
  close(): Promise<void>
}

export function connect(connectionString: string): Database {
  const url = new URL(connectionString)
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('Invalid database URL')
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    url.searchParams.set('sslmode', 'verify-full')
  }
  const pool = new Pool({
    connectionString: url.toString(), max: 5, connectionTimeoutMillis: 10_000,
    enableChannelBinding: true,
  })
  pool.on('error', () => console.error('Idle PostgreSQL connection lost.'))
  function session(client: Pick<Pool, 'query'>): Session {
    return {
      async query(sql, params) { return (await client.query(sql, params)).rows },
      async exec(sql) { await client.query(sql) },
    }
  }
  return {
    ...session(pool),
    async transaction(action) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const result = await action(session(client))
        await client.query('COMMIT')
        return result
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },
    close: () => pool.end(),
  }
}

export async function migrate(db: Database) {
  const directory = new URL('../db/migrations/', import.meta.url)
  const files = (await readdir(directory)).filter(name => name.endsWith('.sql')).sort()
  await db.transaction(async tx => {
    await tx.exec(`
      CREATE TABLE IF NOT EXISTS public.forma_migrations (
        name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
      );
      LOCK TABLE public.forma_migrations IN EXCLUSIVE MODE;
    `)
    const applied = await tx.query<{ name: string }>('SELECT name FROM public.forma_migrations')
    for (const file of files) {
      if (applied.some(row => row.name === file)) continue
      await tx.exec(await readFile(new URL(file, directory), 'utf8'))
      await tx.query('INSERT INTO public.forma_migrations(name) VALUES ($1)', [file])
    }
  })
}

export async function seedDemo(db: Database) {
  const demo = await readFile(new URL('../db/demo.sql', import.meta.url), 'utf8')
  await db.transaction(async tx => {
    await tx.exec('LOCK TABLE forma.issues IN EXCLUSIVE MODE')
    if ((await tx.query('SELECT 1 FROM forma.issues LIMIT 1')).length) {
      throw new Error('Demo requires an empty journal.')
    }
    await tx.exec(demo)
  })
}
