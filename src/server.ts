import { createServer } from 'node:http'
import { api } from './api.ts'
import { connect } from './db.ts'
import { website } from './website.ts'

const url = process.env.DATABASE_URL?.trim()
const port = Number(process.env.PORT ?? 3100)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT')
if (!url && process.env.NODE_ENV === 'production') throw new Error('Production requires DATABASE_URL')

async function openDatabase() {
  if (!url) return (await import('./demo.ts')).createDemo()
  const db = connect(url)
  await db.query('SELECT 1 FROM forma.archive LIMIT 1')
  return db
}

const db = await openDatabase().catch(() => {
  console.error('Cannot open the journal. Check DATABASE_URL and run npm run db:migrate for PostgreSQL.')
  process.exit(1)
})
const server = createServer(async (req, res) => {
  try {
    const path = req.url ?? ''
    const handler = path.startsWith('/api/') || path.split('?')[0] === '/health' ? api : website
    const response = await handler(db, req.method ?? '', path, !url || process.env.FORMA_SAMPLE_EDITION === '1')
    const body = await response.bytes()
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(body)
  } catch {
    res.writeHead(500).end()
  }
})

const host = process.env.HOST || '127.0.0.1'
server.listen(port, host, () => {
  console.log(`Forma (${url ? 'PostgreSQL' : 'in-memory demo'}) http://${host}:${port}/`)
})
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => server.close(() => void db.close()))
}
