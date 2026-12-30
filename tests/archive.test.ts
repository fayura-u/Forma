import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { api } from '../src/api.ts'
import { migrate, seedDemo } from '../src/db.ts'
import { createDemo } from '../src/demo.ts'
import { indexBatch, pending } from '../src/embeddings.ts'

// Never read DATABASE_URL or production credentials from the caller.
const db = await createDemo()
after(() => db.close())
const house = 'house-among-pines'
const get = (path: string) => api(db, 'GET', '/api/v1/' + path)

async function read(path: string) {
  const result = await get(path)
  assert.equal(result.status, 200)
  return result.json()
}

test('migrations are repeatable, demo cannot overwrite existing issues', async () => {
  await migrate(db)
  await assert.rejects(seedDemo(db), /empty journal/)
  await assert.rejects(db.exec("UPDATE forma.projects SET featured = true WHERE slug = 'rain-court' OR slug = 'narrow-atrium'"))
  assert.equal((await read('cover')).data.slug, house)
  assert.equal((await read('issues')).data.length, 2)
})

test('archive supports keyword search, intersections, and deterministic pagination', async () => {
  const first = await read('projects?limit=2')
  const second = await read('projects?limit=2&offset=' + first.next_offset)
  assert.equal(first.next_offset, 2)
  assert.equal(second.next_offset, null)
  assert.equal(new Set([...first.data, ...second.data].map(p => p.slug)).size, 4)
  assert.equal(first.data[0].story, undefined)
  const found = await read('projects?q=northline+daylight&issue=among-trees&country=japan&type=Residential&material=Timber&theme=forest&year=2024')
  assert.equal(found.data.length, 1)
  assert.equal(found.data[0].slug, house)
  assert.equal((await read('projects?q=courtyard')).data.length, 2)
  assert.equal((await read('projects?country=Japan%27%20OR%201=1--')).data.length, 0)
})

test('rejects invalid filters, unknown records, and writes', async () => {
  for (const filter of ['limit=999', 'q=%00', 'q=a&q=b', 'year=-5', 'foo=x', 'offset=1.5']) {
    assert.equal((await get('projects?' + filter)).status, 400)
  }
  assert.equal((await get('projects/unknown')).status, 404)
  assert.equal((await get('projects/unknown/related')).status, 404)
  assert.equal((await api(db, 'POST', '/api/v1/projects')).status, 405)
})

test('drafts, future issues and unapproved media are excluded from reads and indexing', async () => {
  await db.exec(`
    INSERT INTO forma.issues VALUES ('upcoming','Preview',3,'2999-01-01');
    INSERT INTO forma.projects
      (slug,title,issue_slug,featured,published_at,architect,city,country,typology,summary)
    VALUES
      ('preview','Unreleased','upcoming',true,now(),'X','X','X','X','Unreleased'),
      ('draft','Unreleased','among-trees',false,NULL,'X','X','X','X','Unreleased'),
      ('scheduled','Unreleased','among-trees',false,'2999-01-01','X','X','X','X','Unreleased');
    INSERT INTO forma.media VALUES
      ('house-among-pines',0,'photo','https://example.org/private','Not cleared','Test','Pending',false),
      ('house-among-pines',1,'photo','https://example.org/photo','View','Test','Internal note',true);
  `)
  for (const slug of ['preview', 'draft', 'scheduled']) {
    assert.equal((await get('projects/' + slug)).status, 404)
    assert.equal((await get('projects/' + slug + '/related')).status, 404)
  }
  assert.equal((await pending(db)).length, 4)
  assert.equal((await read('projects?q=unreleased')).data.length, 0)
  assert.equal((await read('issues')).data.length, 2)
  assert.equal((await read('cover')).data.image.alt, 'View')
  const detail = (await read('projects/' + house)).data
  assert.equal(detail.media.length, 1)
  assert.equal(detail.media[0].rights_note, undefined)
  assert.equal(detail.index_text, undefined)
})

test('metadata recommendations without API calls, invalid vectors fail before writing', async () => {
  const results = (await read('projects/' + house + '/related')).data
  assert.equal(results.length, 3)
  assert.ok(results.every((p: { slug: string, match_method: string }) => p.slug !== house && p.match_method === 'metadata'))
  const batch = await pending(db)
  await assert.rejects(indexBatch(db, batch, 'fake', async () => Response.json({
    data: batch.map((_, index) => ({ index, embedding: [1] })),
  })), /Invalid embedding/)
  assert.equal((await pending(db)).length, 4)
})

test('mocked semantic ranking, reordered response, incremental refresh and stale fallback', async () => {
  const batch = await pending(db)
  await indexBatch(db, batch, 'fake', async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/embeddings')
    const { input, dimensions } = JSON.parse(String(options?.body))
    assert.equal(dimensions, 512)
    assert.deepEqual(input, batch.map(p => p.index_text))
    assert.doesNotMatch(input.join(' '), /Unreleased|Internal note|eye level/)
    const data = batch.map((row, index) => {
      const embedding = Array(512).fill(0)
      embedding[[house, 'rain-court'].includes(row.slug) ? 0 : index + 1] = 1
      return { index, embedding }
    })
    return Response.json({ data: data.reverse() })
  })
  assert.equal((await pending(db)).length, 0)
  const match = (await read('projects/' + house + '/related')).data[0]
  assert.equal(match.match_method, 'semantic')
  assert.equal(match.slug, 'rain-court')
  await db.query("UPDATE forma.projects SET summary = 'Revised' WHERE slug = $1", [house])
  assert.deepEqual((await pending(db)).map(p => p.slug), [house])
  assert.equal((await read('projects/' + house + '/related')).data[0].match_method, 'metadata')
})
