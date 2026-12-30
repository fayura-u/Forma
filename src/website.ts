import { readFile } from 'node:fs/promises'
import { InvalidFilter, list, project, related } from './archive.ts'
import { about, compare, cover, detail, issueIndex, message, page, projectIndex, type Facets } from './journal.ts'
import type { Session } from './db.ts'
import { photos } from './demo-photos.ts'

const assets = new Map<string, [string, string]>([
  ['/assets/style.css', ['web/style.css', 'text/css']],
  ['/assets/journal.js', ['web/journal.js', 'text/javascript']],
  ['/assets/motion.js', ['web/motion.js', 'text/javascript']],
  ['/assets/gsap.js', ['node_modules/gsap/dist/gsap.min.js', 'text/javascript']],
  ['/assets/anime.js', ['node_modules/animejs/dist/bundles/anime.esm.min.js', 'text/javascript']],
  ['/assets/inter.woff2', ['node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', 'font/woff2']],
  ['/assets/mono.woff2', ['node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2', 'font/woff2']],
])

async function facets(db: Session) {
  const [options] = await db.query<Facets>(`
    SELECT ARRAY(SELECT DISTINCT country FROM forma.archive ORDER BY 1) AS country,
      ARRAY(SELECT DISTINCT unnest(materials) FROM forma.archive ORDER BY 1) AS material,
      ARRAY(SELECT json_build_object('slug', issue_slug, 'title', issue_title)
        FROM forma.archive GROUP BY issue_slug, issue_title, issue_date ORDER BY issue_date DESC) AS issue`)
  return options!
}

export async function website(db: Session, method: string, path: string, demo: boolean) {
  if (method !== 'GET' && method !== 'HEAD') return new Response(null, { status: 405, headers: {Allow:'GET, HEAD'} })
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return new Response(null, { status: 400 })
  const { pathname, searchParams } = new URL(path, 'http://localhost')
  const missing = () => page('Not found', pathname, message('Page not found', 'This page is not in the journal.'), demo, 404)
  const size = 24
  try {
    if (pathname === '/favicon.ico') return new Response(null, {status:204})
    if (pathname.startsWith('/assets/')) {
      if (demo && pathname.startsWith('/assets/photos/')) {
        const photo = [...photos.values()].find(p => p.url === pathname)
        if (!photo) return new Response(null, {status:404})
        return new Response(await readFile(new URL('../' + photo.file, import.meta.url)), {
          headers: {'Content-Type':'image/jpeg', 'Cache-Control':'private, max-age=86400'},
        })
      }
      const asset = assets.get(pathname)
      if (!asset) return new Response(null, {status:404})
      const [file, type] = asset
      const bytes = await readFile(new URL('../' + file, import.meta.url))
      const library = pathname === '/assets/gsap.js' || pathname === '/assets/anime.js'
      return new Response(bytes, {headers:{ 'Content-Type': type, 'Cache-Control': type.startsWith('font/') || library ? 'public, max-age=86400' : 'no-cache' }})
    }
    if (pathname === '/') {
      const index = searchParams.get('cover') ?? '0'
      const start = Number(index)
      if (!/^\d{1,6}$/.test(index) || start > 100000) return missing()
      const [issues, totals] = await Promise.all([
        list(db, new URLSearchParams({offset:index, limit:'1'}), true),
        db.query<{count:number}>('SELECT count(*)::int AS count FROM forma.archive WHERE featured'),
      ])
      const item = issues.data[0]
      if (!item && start) return missing()
      if (!item) return page('Journal', pathname, message('Forma', 'The next issue is in preparation.'), demo)
      const entries = await list(db, new URLSearchParams({issue:item.issue_slug,limit:'6'}))
      return page(item.title, pathname, cover(item, start, totals[0]!.count, entries.data, demo), demo)
    }
    if (pathname === '/projects' || pathname === '/issues') {
      const issues = pathname === '/issues'
      const params = new URLSearchParams()
      for (const key of issues ? ['offset'] : ['q','issue','material','country','offset']) {
        const value = searchParams.get(key)?.trim()
        if (value) params.set(key, value)
      }
      const { data, next_offset } = await list(db, new URLSearchParams([ ...params, ['limit', String(size)] ]), issues)
      if (issues) return page('Issues', pathname, issueIndex(data, Number(params.get('offset')), next_offset !== null, size, demo), demo)
      return page('Project Index', pathname, projectIndex(data, params, await facets(db), next_offset !== null, size, demo), demo)
    }
    if (pathname === '/about') return page('About', pathname, about(), demo)
    if (pathname === '/compare') {
      const left = searchParams.get('left')
      const right = searchParams.get('right')
      if (!left || !right || left === right || ![left,right].every(id => /^[a-z0-9-]+$/.test(id))) return missing()
      const [a, b] = await Promise.all([project(db, left), project(db, right)])
      if (!a || !b) return missing()
      return page(a.title + ' and ' + b.title, pathname, compare(a, b), demo)
    }
    const slug = /^\/projects\/([a-z0-9-]+)$/.exec(pathname)?.[1]
    if (!slug) return missing()
    const [item, matches] = await Promise.all([project(db, slug), related(db, slug)])
    if (!item) return missing()
    return page(item.title, pathname, detail(item, matches ?? [], demo), demo)
  } catch (error) {
    if (error instanceof InvalidFilter) return page('Search', pathname, message('Invalid search', error.message), demo, 400)
    console.error('Journal page failed.', (error as { code?: string }).code)
    return page('Unavailable', pathname, message('Temporarily unavailable', 'Please try again in a moment.'), demo, 503)
  }
}
