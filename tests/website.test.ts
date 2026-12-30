import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createDemo } from '../src/demo.ts'
import { website } from '../src/website.ts'

const db = await createDemo()
after(() => db.close())
const get = (path: string, demo = true) => website(db, 'GET', path, demo)

test('site reads the archive, keeps local photography out of a hosted journal', async () => {
  const cover = await (await get('/')).text()
  assert.match(cover, /href="\/projects\/house-among-pines"/)
  assert.match(cover, /\/assets\/photos\/pines\.jpg/)
  assert.doesNotMatch(await (await get('/',false)).text(), /assets\/photos/)
  assert.equal((await get('/assets/photos/pines.jpg',false)).status,404)
  assert.equal((await get('/assets/photos/.env')).status,404)
  assert.equal((await get('/.env')).status,404)
  assert.equal((await get('/?cover=90')).status,404)
  assert.match(await (await get('/?cover=1')).text(),/Rain Court/)
})

test('filter combinations are linkable and search input is escaped', async () => {
  const found = await (await get('/projects?issue=thresholds&country=Indonesia')).text()
  assert.match(found,/Rain Court/)
  assert.doesNotMatch(found,/House Among Pines|Narrow Atrium/)
  const query = await (await get('/projects?q=%22%3E%3Cscript%3Ebad')).text()
  assert.match(query,/&quot;&gt;&lt;script&gt;bad/)
  assert.doesNotMatch(query,/<script>bad/)
})

test('private projects remain private in article pages, comparisons and the issue selector',async () => {
  await db.exec("UPDATE forma.issues SET published_at = NULL WHERE slug='thresholds'")
  assert.equal((await get('/projects/rain-court')).status,404)
  assert.equal((await get('/compare?left=house-among-pines&right=rain-court')).status,404)
  assert.doesNotMatch(await (await get('/projects')).text(),/Thresholds/)
  await db.exec("UPDATE forma.issues SET published_at = NULL")
  assert.match(await (await get('/')).text(), /next issue is in preparation/)
})
