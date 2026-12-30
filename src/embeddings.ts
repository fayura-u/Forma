import type { Session } from './db.ts'

export const model = 'text-embedding-3-small'
const dimensions = 512
const batchSize = 25

type Pending = { slug: string, index_text: string }
type VectorResult = { index: number, embedding: number[] }

export async function pending(db: Session) {
  return db.query<Pending>(`
    SELECT p.slug, p.index_text FROM forma.archive p
    WHERE NOT EXISTS (
      SELECT 1 FROM forma.embeddings e WHERE e.project_slug = p.slug
        AND e.model = $1 AND e.input_text = p.index_text
    )
    ORDER BY p.slug LIMIT $2`, [model, batchSize])
}

// Only called by the maintenance CLI. Readers never trigger paid requests.
export async function indexBatch(
  db: Session, rows: Pending[], key: string, request = fetch,
) {
  if (!rows.length) return
  if (rows.length > batchSize || !key.trim()) throw new Error('Invalid indexing configuration')
  const response = await request('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model, input: rows.map(row => row.index_text), dimensions, encoding_format: 'float',
    }),
    signal: AbortSignal.timeout(30000),
  })
  if (!response.ok) throw new Error('Embedding request failed with status ' + response.status)
  const { data } = await response.json() as { data: VectorResult[] }
  if (!Array.isArray(data) || data.length !== rows.length) throw new Error('Missing embeddings')
  const ordered = data.sort((a, b) => a.index - b.index)
  for (const [i, result] of ordered.entries()) {
    const v = result.embedding
    if (result.index !== i || !Array.isArray(v) || v.length !== dimensions ||
        !v.every(Number.isFinite) || v.every(n => n === 0)) {
      throw new Error('Invalid embedding')
    }
  }
  for (const [i, row] of rows.entries()) {
    await db.query(`
      INSERT INTO forma.embeddings (project_slug, model, input_text, embedding)
      SELECT slug, $2, index_text, $4::vector FROM forma.archive
      WHERE slug = $1 AND index_text = $3
      ON CONFLICT (project_slug) DO UPDATE SET
        model = excluded.model, input_text = excluded.input_text, embedding = excluded.embedding
    `, [row.slug, model, row.index_text, JSON.stringify(ordered[i]!.embedding)])
  }
}
