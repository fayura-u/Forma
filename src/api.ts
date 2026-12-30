import type { Session } from './db.ts'
import { InvalidFilter, list, project, related } from './archive.ts'

function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': status === 200 ? 'public, max-age=30' : 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(status === 405 ? { Allow: 'GET' } : {}),
    },
  })
}

export async function api(db: Session, method: string, path: string): Promise<Response> {
  if (method !== 'GET') return json({ error: 'Only GET is supported' }, 405)
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
    return json({ error: 'Invalid path' }, 400)
  }
  const { pathname, searchParams } = new URL(path, 'http://localhost')
  const missing = () => json({ error: 'Not found' }, 404)
  try {
    if (pathname === '/health') {
      await db.query('SELECT 1 FROM forma.archive LIMIT 1')
      return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
    }
    if (pathname === '/api/v1/cover') {
      const { data } = await list(db, new URLSearchParams('limit=1'), true)
      return json({ data: data[0] ?? null })
    }
    if (pathname === '/api/v1/issues' || pathname === '/api/v1/projects') {
      return json(await list(db, searchParams, pathname.endsWith('/issues')))
    }
    const route = /^\/api\/v1\/projects\/([a-z0-9-]+)(\/related)?$/.exec(pathname)
    if (!route?.[1]) return missing()
    const data = await (route[2] ? related : project)(db, route[1])
    return data === undefined ? missing() : json({ data })
  } catch (error) {
    if (error instanceof InvalidFilter) return json({ error: error.message }, 400)
    console.error('Journal query failed.')
    return json({ error: 'Journal temporarily unavailable' }, 503)
  }
}
