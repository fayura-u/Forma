import type { Card, Photo, Project } from './archive.ts'
import { photos } from './demo-photos.ts'

// Only literal template markup is trusted. Escape all interpolated strings, including
// captions, database fields and URL parameters, unless they came from another template.
class Markup {
  text: string
  constructor(text: string) { this.text = text }
}

function escape(value: unknown): string {
  if (value instanceof Markup) return value.text
  if (Array.isArray(value)) return value.map(escape).join('')
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

function html(parts: TemplateStringsArray, ...values: unknown[]) {
  return new Markup(parts.reduce((a, b, i) => a + escape(values[i - 1]) + b))
}

const paths = {
  arrow: 'M2 12h20m-9-9 9 9-9 9',
  upRight: 'M3 21 21 3M3 3h18v18',
  search: 'M17 17l6 6M19 10.5a8.5 8.5 0 1 0-17 0 8.5 8.5 0 0 0 17 0',
  close: 'M3 3l18 18M3 21 21 3',
  expand: 'M2 9V2h7m6 0h7v7m0 6v7h-7m-6 0H2v-7',
  menu: 'M1 8h22M1 16h22',
}
function icon(name: keyof typeof paths) {
  return html`<svg class="icon ${name}" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><path d="${paths[name]}"/></svg>`
}
const grid = html`<span class="index-mark" aria-hidden="true"></span>`
const mark = html`<span class="forma-mark" aria-hidden="true"></span>`
const logo = html`<a href="/" class="logo" aria-label="Forma home">${mark}Forma</a>`
function cube(outer: boolean) {
  return html`<div class="${outer ? 'cube-outer' : 'cube-inner'}">
    <div class="face front">${outer ? 'Processing' : ''}</div>
    <div class="face back">${outer ? 'Please wait' : ''}</div>
    <div class="face right">${outer ? mark : ''}</div>
    <div class="face left">${outer ? mark : ''}</div>
    <div class="face top"></div><div class="face bottom"></div>
  </div>`
}
const intro = html`<dialog id="intro" aria-label="Loading Forma">
  <div class="scene" aria-hidden="true">
    <div class="cube-shadow"></div>
    <div class="blur">${cube(false)}</div>
    ${cube(true)}
  </div>
  <div class="load-track" role="progressbar" aria-label="Loading journal"><div></div></div>
</dialog>`
const num = (n: number) => String(n).padStart(2, '0')
const filtersLink = (key: string, value: string) => '/projects?' + new URLSearchParams({[key]: value})

function navigation(path: string) {
  return [['/projects', 'Project Index'], ['/issues', 'Issues'], ['/about', 'About']].map(([url, name]) =>
    html`<a href="${url}" aria-current="${url === path ? 'page' : 'false'}">${url === '/projects' ? grid : ''}${name}</a>`)
}

export function page(title: string, path: string, body: Markup, demo: boolean, status = 200) {
  const nav = navigation(path)
  const doc = html`<!doctype html>
<html lang="en"><head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#e8e6e0">
  <meta name="description" content="Forma is an independent architecture journal. Read the current feature or explore buildings by issue, location and material.">
  ${demo ? html`<meta name="robots" content="noindex">` : ''}
  <title>${title} — Forma</title>
  <link rel="icon" type="image/png" href="/assets/forma.png">
  <link rel="apple-touch-icon" href="/assets/forma.png">
  <link rel="preload" href="/assets/forma.png" as="image">
  <link rel="preload" href="/assets/inter.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/assets/gsap.js" as="script" media="(prefers-reduced-motion: no-preference)">
  <link rel="modulepreload" href="/assets/anime.js" media="(prefers-reduced-motion: no-preference)">
  <link rel="stylesheet" href="/assets/style.css">
  <link rel="stylesheet" href="/assets/intro.css">
  <script type="module" src="/assets/journal.js"></script>
</head><body>
  ${status === 200 ? intro : ''}
<a class="skip" href="#main">Skip to content</a>
<header class="mast">
  ${logo}
  <span class="descriptor mono">Independent<br>Architecture Journal</span>
  <nav aria-label="Main">${nav}</nav>
  <a class="find hit" href="/projects#q" aria-label="Search projects" data-open="search">${icon('search')}</a>
  <button class="hamburger hit" data-open="menu" aria-label="Open navigation">${icon('menu')}</button>
</header>
<main id="main">${body}</main>
<span id="issue-status" role="status"></span>
<footer>
  <div class="foot-top"><a class="mono" href="/">Forma — Architecture Journal</a>
    <a class="mono" href="#main">Back to top ↑</a></div>
  <div class="foot-main">${logo}<nav aria-label="Footer">${nav}</nav></div>
  ${demo ? html`<small>Preview edition · Fictional projects and studios</small>` : ''}
</footer>
<dialog id="menu" aria-label="Navigation">
  <div class="dialog-bar">${logo}<button class="hit" data-close aria-label="Close navigation">${icon('close')}</button></div>
  <nav aria-label="Mobile">${nav}</nav>
  <a href="/projects#q" data-open="search">Search ${icon('search')}</a>
</dialog>
<dialog id="search" aria-label="Search the journal">
  <div class="dialog-bar"><span class="mono">Search the journal</span><button class="hit" data-close aria-label="Close search">${icon('close')}</button></div>
  <form role="search" action="/projects">
    <input type="search" name="q" aria-label="Keywords" autocomplete="off" placeholder="Project, place, material…" maxlength="160" required autofocus>
    <button class="hit" aria-label="Search">${icon('arrow')}</button>
  </form>
  <div class="suggestions" aria-live="polite"></div>
  <a href="/projects" class="small-link">All projects ${icon('upRight')}</a>
</dialog>
<dialog id="viewer" aria-label="Enlarged photograph">
  <button class="hit" data-close aria-label="Close photograph">${icon('close')}</button>
  <button class="zoom mono" aria-pressed="false">Zoom in +</button>
  <div class="pan" tabindex="0" aria-label="Photograph"><div class="viewer-media"></div></div>
</dialog>
</body></html>`
  return new Response(doc.text, { status, headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' https:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
  } })
}

export function message(title: string, description: string) {
  return html`<section class="sheet"><h1>${title}</h1><p class="lead">${description}</p>
    <a class="small-link" href="/projects">Project Index ${icon('arrow')}</a></section>`
}

function photo(img: Photo, priority = true) {
  return html`<div class="photo">
    <img src="${img.url}" alt="${img.alt}"
      loading="${priority ? 'eager' : 'lazy'}" fetchpriority="${priority ? 'high' : 'auto'}">
    <button class="expand-button hit" data-enlarge aria-label="Enlarge photograph">${icon('expand')}</button>
  </div>`
}

function preview(item: Card, demo: boolean) {
  const image = item.image ?? (demo && photos.get(item.slug))
  return image ? html`data-preview="${image.url}" data-caption="${item.city}, ${item.country}"` : ''
}

function indexRows(items: Card[], demo: boolean, offset = 0) {
  return html`<div class="rows">
    <div class="row labels mono"><span>No.</span><span>Project</span><span>Architect</span><span>Location</span><span>Year</span></div>
    ${items.map((item, i) => html`<a class="row entry" href="/projects/${item.slug}" ${preview(item, demo)}>
      <span class="mono">${num(offset + i + 1)}</span><strong>${item.title}</strong>
      <span>${item.architect}</span><span>${item.city}, ${item.country}</span>
      <span class="mono">${item.completion_year ?? '—'}</span>${icon('upRight')}
    </a>`)}
  </div>`
}

export function cover(item: Card, position: number, count: number, entries: Card[], demo: boolean) {
  const image = item.image ?? (demo && photos.get(item.slug))
  const jump = (step: number) => {
    const next = (position + step + count) % count
    return next ? '/?cover=' + next : '/'
  }
  return html`<section class="cover" aria-label="Featured project" data-issue="${num(item.issue_number)}" data-position="${position}">
    ${image ? photo(image) : html`<div class="print-cover" aria-hidden="true">
      <span>${num(item.issue_number)}</span>
      <div><span class="mono">${item.issue_title}</span><p>${item.summary}</p></div>
    </div>`}
    <a class="cover-link" href="/projects/${item.slug}">
      <div class="cover-info">
        <div class="overline mono"><span>Issue ${num(item.issue_number)}</span><i></i>${item.issue_title}</div>
        <h1>${item.title} ${icon('upRight')}</h1>
        <div class="location">${item.city}, ${item.country}${item.completion_year ? html`<span>·</span>${item.completion_year}` : ''}</div>
      </div>
    </a>
    ${count > 1 ? html`<nav class="pager" aria-label="Issue covers">
      <a class="hit previous" href="${jump(-1)}" aria-label="Previous cover">${icon('arrow')}</a>
      <span class="mono">${num(position + 1)} <span>/</span> ${num(count)}</span>
      <a class="hit next" href="${jump(1)}" aria-label="Next cover">${icon('arrow')}</a>
    </nav>` : ''}
  </section>
  <section class="sheet contents">
    <div class="subhead"><h2>In this issue</h2><a href="${filtersLink('issue', item.issue_slug)}" class="small-link">${item.issue_title} ${icon('upRight')}</a></div>
    ${indexRows(entries, demo)}
    <a class="small-link all" href="/projects">${grid} Full project index</a>
  </section>`
}

export type Facets = {country: string[], material: string[], issue: {slug: string, title: string}[]}

function pagination(path: string, params: URLSearchParams, offset: number, size: number, more: boolean) {
  function href(n: number) {
    const query = new URLSearchParams(params)
    query.set('offset', String(n))
    return path + '?' + query
  }
  return html`<nav class="pages" aria-label="Pages">
    ${offset > 0 ? html`<a href="${href(Math.max(offset - size, 0))}">← Previous</a>` : ''}
    ${more ? html`<a href="${href(offset + size)}">Next →</a>` : ''}</nav>`
}

export function projectIndex(items: Card[], params: URLSearchParams, facets: Facets, more: boolean, size: number, demo: boolean) {
  const offset = Number(params.get('offset') || 0)
  function select(key: keyof Facets, label: string) {
    return html`<select name="${key}" aria-label="${label}">
      <option value="">All ${label}</option>
      ${facets[key].map(value => {
        const { slug, title } = typeof value === 'string' ? {slug: value, title: value} : value
        const selected = params.get(key) === slug
        return html`<option value="${slug}" ${selected ? 'selected' : ''}>${title}</option>`
      })}
    </select>`
  }
  return html`<section class="sheet">
    <h1>Project Index</h1>
    <form class="filters" action="/projects">
      <label>${icon('search')}<input id="q" type="search" name="q" aria-label="Search projects" maxlength="160" value="${params.get('q')}" placeholder="Search projects"></label>
      ${select('issue','issues')}${select('country','countries')}${select('material','materials')}
      <button>Apply ${icon('arrow')}</button>
    </form>
    ${params.size ? html`<a href="/projects" class="reset mono">Clear filters ×</a>` : ''}
    ${items.length ? indexRows(items, demo, offset) : html`<p class="lead">No projects found. Try a different search or <a href="/projects">clear the filters</a>.</p>`}
    ${pagination('/projects', params, offset, size, more)}
  </section>`
}

export function issueIndex(items: (Card & {issue_date: Date})[], offset: number, more: boolean, size: number, demo: boolean) {
  return html`<section class="sheet">
    <h1>Issues</h1>
    ${items.length ? items.map(p => html`<a class="edition" href="${filtersLink('issue', p.issue_slug)}" ${preview(p, demo)}>
      <span class="mono">Issue ${num(p.issue_number)}</span>
      <strong>${p.issue_title}</strong>
      <span>${new Date(p.issue_date).toLocaleDateString('en-GB', {timeZone:'UTC', month:'long',year:'numeric'})}</span>
      ${icon('upRight')}
    </a>`) : html`<p>No issues on this page.</p>`}
    ${pagination('/issues', new URLSearchParams(), offset, size, more)}
  </section>`
}

export function detail(item: Project, matches: Card[], demo: boolean) {
  const image = item.image ?? (demo && photos.get(item.slug))
  return html`<article>
    <div class="sheet title-block">
      <a class="mono" href="${filtersLink('issue',item.issue_slug)}">Issue ${num(item.issue_number)} — ${item.issue_title} ↗</a>
      <h1>${item.title}</h1>
      <p>${item.architect} &nbsp; / &nbsp; ${item.city}, ${item.country} &nbsp; / &nbsp; ${item.completion_year}</p>
    </div>
    ${image ? html`<figure>${photo(image)}
      <figcaption class="mono">${demo ? 'Illustrative photograph · ' : ''}${image.credit}</figcaption></figure>` : ''}
    <div class="reading sheet">
      <dl>
        <dt>Architect</dt><dd>${item.architect}</dd>
        <dt>Location</dt><dd>${item.city}, ${item.country}</dd>
        <dt>Programme</dt><dd>${item.typology}</dd>
        <dt>Materials</dt><dd>${item.materials.map(m => html`<a href="${filtersLink('material',m)}">${m}</a> `)}</dd>
      </dl>
      <div>
        <p class="lead">${item.summary}</p>
        <p class="story">${item.story}</p>
        ${item.source_url ? html`<a class="small-link" href="${item.source_url}">Project source ${icon('upRight')}</a>` : ''}
      </div>
    </div>
    ${item.media.filter(img => img.url !== item.image?.url).map(img => html`<figure class="secondary">
      ${photo(img,false)}<figcaption class="mono">${img.alt} — ${img.credit}</figcaption>
    </figure>`)}
  </article>
  ${matches.length ? html`<section class="sheet related">
    <div class="subhead">
      <h2>Related projects</h2>
      <form action="/compare" class="compare-form">
        <input type="hidden" name="left" value="${item.slug}">
        <select name="right" aria-label="Project to compare with ${item.title}">
          ${matches.map(match => html`<option value="${match.slug}">${match.title}</option>`)}
        </select>
        <button class="small-link">Compare ${icon('arrow')}</button>
      </form>
    </div>
    ${indexRows(matches, demo)}
  </section>` : ''}`
}

export function compare(a: Project, b: Project) {
  const pair = [a, b]
  const rows: [string, (p: Project) => string | number | Markup | null][] = [
    ['Architect', p => p.architect],
    ['Location', p => p.city + ', ' + p.country],
    ['Completion', p => p.completion_year ?? '—'],
    ['Programme', p => p.typology],
    ['Materials', p => p.materials.join(', ') || '—'],
    ['Themes', p => p.themes.join(', ') || '—'],
    ['Issue', p => html`<a href="${filtersLink('issue', p.issue_slug)}">${p.issue_title} ↗</a>`],
    ['Synopsis', p => p.summary],
  ]
  return html`<section class="sheet compare">
    <h1>Compare projects</h1>
    <table>
      <thead><tr><td></td>
      ${pair.map(p => html`<th scope="col"><a href="/projects/${p.slug}">${p.title} ↗</a></th>`)}
      </tr></thead>
      <tbody>${rows.map(([name, value]) => html`<tr>
        <th scope="row" class="mono">${name}</th>
        ${pair.map(p => html`<td>${value(p)}</td>`)}
      </tr>`)}</tbody>
    </table>
    <a href="/projects/${a.slug}" class="small-link all">← Back to ${a.title}</a>
  </section>`
}

export function about() {
  return html`<section class="sheet about">
    <h1>About Forma</h1>
    <div class="reading">
      <span class="mono">Editorial note</span>
      <div>
        <p class="lead">Forma is an independent journal about buildings and the places they occupy.</p>
        <p>Each issue opens with a single building. From there, we follow one idea across projects, from the way a house sits among trees to the passage between a street and a courtyard.</p>
        <p>Read by <a href="/issues">issue</a>, or use the <a href="/projects">project index</a> to follow a material, a place or an architect.</p>
      </div>
    </div>
  </section>`
}
