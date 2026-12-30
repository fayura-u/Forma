// npm run test:browser with the demo running. No external services or saved screenshots.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const base = process.env.FORMA_URL || 'http://127.0.0.1:3100'
const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'})
const errors = []
try {
  const page = await browser.newPage({baseURL:base})
  page.setDefaultTimeout(6000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.text().includes('Using standard journal navigation')) errors.push(message.text())
  })
  await page.emulateMedia({reducedMotion:'no-preference'})
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.url())
  })
  async function fits() {
    await page.evaluate(() => document.fonts.ready)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), page.url())
  }
  await page.goto('/')
  await page.locator('.reading-position').waitFor({state:'attached'})
  assert(await page.evaluate(() => Boolean(window.gsap?.version)))
  // A retained masthead distinguishes an animated change from an ordinary page load.
  const mast = await page.locator('.mast').elementHandle()
  await page.getByRole('heading', {name:'House Among Pines'}).waitFor()
  assert(await page.locator('.cover img').evaluate(img => img.naturalWidth > 0))
  await page.getByRole('button',{name:'Enlarge photograph'}).click()
  await page.locator('.zoom').click()
  assert(await page.locator('#viewer.magnified').isVisible())
  await page.keyboard.press('Escape')
  await page.keyboard.press('ArrowRight')
  await page.waitForURL('**/?cover=1')
  assert(await mast.evaluate(el => el === document.querySelector('.mast')))
  assert.equal(await page.locator('.press-digit').textContent(),'01')
  assert.equal(await page.locator('#issue-status').textContent(),'Rain Court')
  await page.getByRole('heading', {name:'Rain Court'}).waitFor()
  await page.locator('.previous').click()
  await page.waitForURL(base + '/')
  await page.goBack()
  await page.locator('.cover[data-position="1"]').waitFor()
  await page.goForward()
  await page.locator('.cover[data-position="0"]').waitFor()
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.locator('.reading-position').waitFor({state:'detached'})
  assert.equal(await page.locator('.press, .word-mask, .framing-guide').count(), 0)
  assert.equal(await page.locator('.cover h1').innerText().then(s => s.trim()),'House Among Pines')
  await page.goto('/projects')
  assert.equal(await page.evaluate(() => performance.getEntriesByType('resource')
    .some(r => /\/assets\/(gsap|anime|motion)\.js/.test(r.name))),false)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.locator('.reading-position').waitFor({state:'attached'})
  await page.locator('.entry').first().hover()
  await page.waitForFunction(() => document.querySelector('.preview-plate img')?.naturalWidth > 0)
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  await page.waitForFunction(() => document.querySelector('.reading-position').getBoundingClientRect().width > 50)
  console.log('Animated issue change, history, reduced motion, hover and progress passed')
  await page.keyboard.press('/')
  await page.locator('#search input').fill('canopy')
  await page.locator('.suggestions a').filter({hasText:'Canopy Room'}).click()
  await page.waitForURL('**/projects/canopy-room')
  await page.locator('.compare-form select').selectOption('house-among-pines')
  await page.locator('.compare-form button').click()
  await page.waitForURL('**/compare?**')
  assert.equal(await page.locator('thead th').count(),2)
  console.log('Desktop cover, keyboard, viewer, live search and comparison passed')
  await page.setViewportSize({width:390,height:844})
  await page.locator('.hamburger').click()
  await page.locator('#menu nav a[href="/issues"]').click()
  await page.waitForURL('**/issues')
  await page.locator('.edition').filter({hasText:'Thresholds'}).click()
  await page.waitForURL('**/projects?issue=thresholds')
  assert.equal(await page.locator('.entry').count(),2)
  await page.selectOption('select[name="country"]','Indonesia')
  await page.locator('.filters button').click()
  await page.waitForURL('**/projects?**country=Indonesia**')
  assert.equal(await page.locator('.entry').count(),1)
  await page.locator('.entry').click()
  await page.waitForURL('**/projects/rain-court')
  assert(await page.locator('figure img').evaluate(img => img.naturalWidth > 0))
  console.log('Mobile menu, past issue, filters and reading passed')
  for (const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:width===320?568:860})
    for (const url of ['/','/?cover=1','/projects','/issues','/about','/projects/house-among-pines',
      '/compare?left=house-among-pines&right=rain-court']) {
      await page.goto(url)
      await fits()
    }
    console.log('Page widths passed at',width)
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
