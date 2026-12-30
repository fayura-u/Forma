import type { Session } from './db.ts'
import { model } from './embeddings.ts'

export type Photo = { url: string, alt: string, credit: string }
export type Card = {
  slug: string, title: string, summary: string, architect: string, city: string,
  country: string, completion_year: number | null, typology: string,
  materials: string[], themes: string[], issue_slug: string, issue_number: number,
  issue_title: string, image: Photo | null
}
export type Project = Card & {
  story: string, source_url: string | null, media: (Photo & { kind: string })[]
}

// Keep the public projection explicit. Never return full stories or vectors in lists.
const card = `
  p.slug, p.title, p.summary, p.architect, p.city, p.country, p.completion_year,
  p.typology, p.materials, p.themes, p.latitude, p.longitude, p.featured, p.issue_slug,
  p.issue_title, p.issue_number, p.published_at,
  (SELECT json_build_object('url', url, 'alt', alt, 'credit', credit)
     FROM forma.public_media WHERE project_slug = p.slug AND kind = 'photo'
     ORDER BY position LIMIT 1) AS image`

export class InvalidFilter extends Error {}

function parameter(params: URLSearchParams, name: string, max = 80) {
  if (!params.has(name)) return
  const value = params.get(name)!.trim()
  if (!value || value.length > max || value.includes('\0') || params.getAll(name).length > 1) {
    throw new InvalidFilter('Invalid parameter ' + name)
  }
  return value
}

function integer(params: URLSearchParams, name: string, fallback: number, min: number, max: number) {
  const raw = parameter(params, name)
  if (!raw) return fallback
  if (!/^\d+$/.test(raw) || Number(raw) < min || Number(raw) > max) {
    throw new InvalidFilter(`${name} must be an integer from ${min} to ${max}`)
  }
  return Number(raw)
}

export async function list(db: Session, params: URLSearchParams, issues = false) {
  const allowed = ['limit', 'offset']
  if (!issues) allowed.push('q', 'issue', 'country', 'type', 'material', 'theme', 'year')
  for (const key of params.keys()) {
    if (!allowed.includes(key)) throw new InvalidFilter('Unknown parameter')
  }
  const limit = integer(params, 'limit', 20, 1, 50)
  const offset = integer(params, 'offset', 0, 0, 100000)
  const values: unknown[] = []
  const bind = (value: unknown) => '$' + values.push(value)
  const filters = issues ? ['p.featured'] : []
  const q = parameter(params, 'q', 160)
  let rank = ''
  if (q) {
    const phrase = `plainto_tsquery('simple', ${bind(q)})`
    filters.push(`p.search_document @@ ${phrase}`)
    rank = `ts_rank(p.search_document, ${phrase}) DESC,`
  }
  const issue = parameter(params, 'issue')
  const country = parameter(params, 'country')
  const type = parameter(params, 'type')
  const material = parameter(params, 'material')
  const theme = parameter(params, 'theme')
  const year = integer(params, 'year', 0, 1, 9999)
  if (issue) filters.push('p.issue_slug = ' + bind(issue))
  if (country) filters.push(`lower(p.country) = lower(${bind(country)})`)
  if (type) filters.push(`lower(p.typology) = lower(${bind(type)})`)
  if (material) filters.push(`p.materials @> ARRAY[lower(${bind(material)})]`)
  if (theme) filters.push(`p.themes @> ARRAY[lower(${bind(theme)})]`)
  if (year) filters.push('p.completion_year = ' + bind(year))

  const rows = await db.query<Card & {issue_date: Date}>(`
    SELECT ${card}, p.issue_date
    FROM forma.archive p
    ${filters.length ? 'WHERE ' + filters.join(' AND ') : ''}
    ORDER BY ${rank} p.issue_date DESC, p.featured DESC, p.published_at DESC, p.slug
    LIMIT ${bind(limit + 1)} OFFSET ${bind(offset)}`, values)
  return { data: rows.slice(0, limit), next_offset: rows.length > limit ? offset + limit : null }
}

export async function project(db: Session, slug: string) {
  const [entry] = await db.query<Project>(`
    SELECT ${card}, p.story, p.source_url,
      COALESCE((SELECT json_agg(json_build_object(
        'kind', kind, 'url', url, 'alt', alt, 'credit', credit) ORDER BY position)
        FROM forma.public_media WHERE project_slug = p.slug), '[]') AS media
    FROM forma.archive p WHERE p.slug = $1`, [slug])
  return entry
}

export async function related(db: Session, slug: string) {
  // A missing or outdated embedding should never block discovery.
  const [entry] = await db.query<{ data: Card[] }>(`
    WITH candidates AS (
      SELECT a.*, e.embedding FROM forma.archive a
      LEFT JOIN forma.embeddings e ON e.project_slug = a.slug
        AND e.model = $2 AND e.input_text = a.index_text
    )
    SELECT ARRAY(
      SELECT row_to_json(match) FROM (
        SELECT ${card}, CASE WHEN p.embedding IS NOT NULL AND origin.embedding IS NOT NULL
          THEN 'semantic' ELSE 'metadata' END AS match_method
        FROM candidates p WHERE p.slug <> origin.slug
        ORDER BY (p.embedding <=> origin.embedding) ASC NULLS LAST,
          ((p.materials && origin.materials)::int + (p.themes && origin.themes)::int
           + (p.typology = origin.typology)::int + (p.architect = origin.architect)::int) DESC,
          p.slug
        LIMIT 4
      ) match
    ) AS data FROM candidates origin WHERE origin.slug = $1`, [slug, model])
  return entry?.data
}
