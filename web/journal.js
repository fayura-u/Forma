const search = document.querySelector('#search')
const input = search.querySelector('input')
const suggestions = search.querySelector('.suggestions')
const viewer = document.querySelector('#viewer')
const pan = viewer.querySelector('.pan')
const zoom = viewer.querySelector('.zoom')
let controller
let debounce

// Motion enhances normal document links. Loading the libraries is optional.
const preference = matchMedia('(prefers-reduced-motion: no-preference)')
async function playIntro(dialog) {
  const navigation = performance.getEntriesByType('navigation')[0]
  const internal = document.referrer.startsWith(location.origin + '/')
  if (!dialog || !preference.matches || navigation?.type === 'back_forward' ||
      (internal && navigation?.type !== 'reload')) return

  const close = () => dialog.close()
  dialog.showModal()
  const timeout = setTimeout(close, 10000)
  preference.addEventListener('change', close, {once:true})
  window.addEventListener('pagehide', close, {once:true})
  dialog.addEventListener('close', () => {
    clearTimeout(timeout)
    preference.removeEventListener('change', close)
    window.removeEventListener('pagehide', close)
  }, {once:true})

  try {
    const track = dialog.querySelector('.load-track')
    const logo = new Image()
    logo.src = document.querySelector('link[rel="icon"]').href
    const assets = [
      logo.decode(),
      document.fonts.load('400 16px Inter'),
      document.fonts.load('500 12px Plex'),
      ...Array.from(document.querySelectorAll('main img:not([loading="lazy"])'), img => img.decode()),
    ]
    let completed = 0
    track.setAttribute('aria-valuenow', '0')
    await Promise.allSettled(assets.map(asset => asset.finally(() => {
      if (!dialog.open) return
      const progress = ++completed / assets.length
      track.firstElementChild.style.transform = `scaleX(${progress})`
      track.setAttribute('aria-valuenow', String(Math.round(progress * 100)))
    })))
    if (!dialog.open) return
    clearTimeout(timeout)
    await dialog.animate([
      {opacity:1, backdropFilter:'blur(24px)'},
      {opacity:0, backdropFilter:'blur(0px)'},
    ], {delay:500, duration:550, easing:'ease-in-out', fill:'forwards'}).finished
  } finally {
    close()
  }
}
playIntro(document.querySelector('#intro'))
let motion
async function setMotion() {
  if (!preference.matches) {
    motion?.dispose()
    motion = undefined
    return
  }
  try {
    const { mount } = await import('./motion.js')
    if (!motion && preference.matches) motion = mount()
  } catch (error) {
    console.warn('Using standard journal navigation.', error)
  }
}
preference.addEventListener('change', setMotion)
setMotion()

function show(dialog, source) {
  document.querySelector('dialog[open]')?.close()
  dialog.showModal()
  motion?.revealDialog(dialog, source)
  if (dialog === search) {
    input.focus()
    input.select()
    lookup()
  }
}

async function lookup() {
  controller?.abort()
  const { signal } = controller = new AbortController()
  const query = new URLSearchParams({ limit: '5' })
  if (input.value.trim()) query.set('q', input.value.trim())
  suggestions.textContent = 'Searching…'
  try {
    const response = await fetch('/api/v1/projects?' + query, { signal })
    if (!response.ok) throw new Error()
    const { data } = await response.json()
    if (signal.aborted) return
    suggestions.replaceChildren()
    if (!data.length) suggestions.textContent = 'No results. Try another place or material.'
    for (const project of data) {
      const link = document.createElement('a')
      link.href = '/projects/' + encodeURIComponent(project.slug)
      const meta = document.createElement('span')
      meta.className = 'mono'
      meta.textContent = [project.city, project.completion_year].filter(Boolean).join(' / ')
      link.append(project.title, meta)
      suggestions.append(link)
    }
    motion?.revealResults(suggestions)
  } catch {
    if (!signal.aborted) suggestions.textContent = 'Search unavailable. Try the project index.'
  }
}

input.addEventListener('input', () => {
  controller?.abort()
  clearTimeout(debounce)
  debounce = setTimeout(lookup, 160)
})
search.addEventListener('close', () => {
  clearTimeout(debounce)
  controller?.abort()
})

for (const link of document.querySelectorAll('[data-open]')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    show(document.getElementById(link.dataset.open))
  })
}
for (const dialog of document.querySelectorAll('dialog:not(#intro)')) {
  dialog.querySelector('[data-close]').onclick = () => dialog.close()
  dialog.addEventListener('close', () => motion?.resetDialog(dialog))
  dialog.addEventListener('click', event => {
    if (event.target === dialog && event.clientY > dialog.getBoundingClientRect().bottom) dialog.close()
  })
}
function toggleZoom() {
  motion?.finishDialog(viewer)
  const magnified = viewer.classList.toggle('magnified')
  zoom.setAttribute('aria-pressed', String(magnified))
  zoom.textContent = magnified ? 'Zoom out −' : 'Zoom in +'
  pan.scrollTo((pan.scrollWidth - pan.clientWidth) / 2, (pan.scrollHeight - pan.clientHeight) / 2)
}
zoom.onclick = toggleZoom
pan.onclick = toggleZoom
viewer.addEventListener('close', () => {
  if (viewer.classList.contains('magnified')) toggleZoom()
  viewer.querySelector('.viewer-media').replaceChildren()
})
function bindPhotos(root) {
  for (const button of root.querySelectorAll('[data-enlarge]')) {
    const photo = button.closest('.photo')
    const img = photo.querySelector('img')
    img.addEventListener('error', () => img.hidden = true)
    if (img.complete && !img.naturalWidth) img.hidden = true
    button.onclick = () => {
      const large = photo.cloneNode(true)
      large.querySelector('button').remove()
      const copy = large.querySelector('img')
      copy.removeAttribute('style')
      copy.loading = 'eager'
      viewer.querySelector('.viewer-media').replaceChildren(large)
      show(viewer, img)
    }
  }
}
bindPhotos(document)

document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || document.querySelector('dialog[open]')) return
  if (event.target.matches('input, textarea, select, [contenteditable]')) return
  if (event.key === '/') {
    event.preventDefault()
    show(search)
  }
  const covers = document.querySelector('.pager')
  if (!covers || covers.getBoundingClientRect().bottom < 0) return
  if (event.key === 'ArrowLeft') covers.querySelector('.previous').click()
  if (event.key === 'ArrowRight') covers.querySelector('.next').click()
})

let touch
document.addEventListener('touchstart', event => {
  touch = event.target.closest('.cover') && event.touches.length === 1 ? event.touches[0] : null
}, { passive:true })
document.addEventListener('touchend', event => {
  const covers = document.querySelector('.pager')
  if (!covers || !touch) return
  const dx = event.changedTouches[0].clientX - touch.clientX
  const dy = event.changedTouches[0].clientY - touch.clientY
  if (Math.abs(dx) > 75 && Math.abs(dx) > Math.abs(dy) * 2) {
    covers.querySelector(dx < 0 ? '.next' : '.previous').click()
  }
  touch = null
}, { passive:true })

// Keep the masthead still as successive issues pass underneath it. A failed
// request, disabled animations or a modified click uses normal page navigation.
let pending
async function preparePhoto(url, signal) {
  const photo = new Image()
  photo.src = url
  let timeout
  try {
    // Let the photo load normally if decoding stalls. Never hold a navigation
    // indefinitely while waiting for a third-party image server.
    await Promise.race([
      photo.decode().catch(() => {}),
      new Promise(resolve => {
        timeout = setTimeout(resolve, 2200)
        signal.addEventListener('abort', resolve, {once:true})
      }),
    ])
  } finally {
    clearTimeout(timeout)
  }
}

async function changeCover(url, direction, push) {
  pending?.abort()
  const request = pending = new AbortController()
  const current = document.querySelector('.cover')
  const focused = current.querySelector('.pager :focus')?.classList.contains('previous') ? '.previous' : '.next'
  const restoreFocus = !!current.querySelector('.pager :focus')
  current.setAttribute('aria-busy', 'true')
  try {
    const response = await fetch(url, {signal:AbortSignal.any([request.signal, AbortSignal.timeout(8000)])})
    if (!response.ok) throw new Error()
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html')
    const main = doc.querySelector('main')
    const cover = main?.querySelector('.cover')
    if (!cover) throw new Error()
    const img = cover.querySelector('.photo img')
    if (img) await preparePhoto(img.src,request.signal)
    if (request.signal.aborted) return
    motion?.finishCover()
    document.querySelector('main').replaceWith(main)
    document.title = doc.title
    if (push) history.pushState(null, '', url)
    window.scrollTo(0, 0)
    bindPhotos(main)
    if (restoreFocus) cover.querySelector(focused)?.focus({preventScroll:true})
    document.querySelector('#issue-status').textContent = cover.querySelector('h1').textContent.trim()
    motion?.turn(current, cover, direction)
  } catch {
    if (!request.signal.aborted) location.assign(url)
  } finally {
    if (pending === request) {
      current.removeAttribute('aria-busy')
      pending = undefined
    }
  }
}

document.addEventListener('click', event => {
  const link = event.target.closest('.pager a')
  if (!link || !motion || event.defaultPrevented || event.button || event.altKey ||
      event.metaKey || event.ctrlKey || event.shiftKey) return
  event.preventDefault()
  changeCover(link.href, link.matches('.next') ? 1 : -1, true)
})
window.addEventListener('popstate', () => {
  const cover = document.querySelector('.cover')
  if (!cover) return
  pending?.abort()
  const index = Number(new URL(location.href).searchParams.get('cover') ?? 0)
  const previous = Number(cover.dataset.position)
  if (index !== previous) changeCover(location.href, index > previous ? 1 : -1, false)
})
window.addEventListener('pagehide', () => pending?.abort())
