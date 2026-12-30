import { animate, stagger } from './anime.js'

// The minified GSAP distribution is a classic UMD script, not an ES module.
await new Promise((resolve, reject) => {
  const script = document.createElement('script')
  script.src = '/assets/gsap.js'
  script.onload = () => window.gsap ? resolve() : reject(new Error('GSAP unavailable'))
  script.onerror = reject
  document.head.append(script)
})
const { gsap } = window
const $ = (selector, root = document) => root.querySelector(selector)
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)]

function layer(className, parent, text = '') {
  const el = document.createElement('div')
  el.className = className
  el.setAttribute('aria-hidden', 'true')
  el.textContent = text
  parent.append(el)
  return el
}

// Let each word rise from its own baseline. Restore the original text nodes
// afterwards so long titles can reflow and be copied without extra markup.
function typeIn(tl, title, at) {
  const original = [...title.childNodes]
  const words = []
  const nodes = original.flatMap(node => {
    if (node.nodeType !== Node.TEXT_NODE) return node
    return node.textContent.split(/(\s+)/).map(part => {
      if (!part.trim()) return part
      const mask = document.createElement('span')
      mask.className = 'word-mask'
      const word = document.createElement('span')
      word.textContent = part
      mask.append(word)
      words.push(word)
      return mask
    })
  })
  if (!words.length) return
  title.replaceChildren(...nodes)
  tl.from(words, {
    yPercent: 112, duration: .72, ease: 'power4.out',
    stagger: Math.min(.065, .28 / words.length),
    onComplete: () => title.replaceChildren(...original),
  }, at)
  const arrow = $('svg', title)
  if (arrow) tl.from(arrow, {opacity:0, x:-15, y:15, duration:.48, clearProps:'opacity,transform'}, at + .25)
}

// A set of upright blue plates on arrival. Changing issue moves a single
// numbered spread sideways, revealing the incoming photograph behind it.
function openCover(cover, old, direction = 1) {
  const opening = !old
  const frame = layer('press', cover)
  frame.inert = true
  const tl = gsap.timeline({ defaults:{ease:'power3.out'}, onComplete:() => frame.remove() })
  const start = opening ? .15 : .59
  if (opening) {
    const columns = innerWidth > 720 ? 5 : 3
    for (let i = 0; i < columns; i++) {
      const strip = layer('press-strip', frame)
      // The next plate covers its neighbour's subpixel seam.
      strip.style.left = (i * 100 / columns) + '%'
      strip.style.width = `calc(${100 / columns}% + 1px)`
    }
    tl.to(frame.children, {
      yPercent:-101, stagger:.052, duration:.73, ease:'power3.inOut',
    }, 0)
  } else {
    const sheet = layer('press-sheet', frame)
    layer('press-digit', sheet, cover.dataset.issue)
    layer('press-caption mono', sheet, $('.overline', cover).textContent.replace(/^Issue \d+/, ''))
    const previous = $('.photo, .print-cover', old)
    if (previous) {
      const leaving = layer('press-out', frame)
      $('button',previous)?.remove()
      leaving.append(previous)
      tl.to(leaving, {xPercent:-100 * direction, duration:.58, ease:'power3.inOut'}, 0)
      tl.to(previous, {xPercent:26 * direction, duration:.58, ease:'power3.inOut'}, 0)
    }
    tl.to(sheet,{xPercent:-100 * direction, duration:.65, ease:'power3.inOut'},.48)
      .from($('.press-digit', sheet),{xPercent:22 * direction, duration:.66},.08)
  }
  const img = $('.photo img',cover)
  if (img) tl.from(img, {
    scale:opening ? 1.12 : 1.08, xPercent:opening ? 0 : direction * 3,
    duration:1.3, clearProps:'transform',
  },start)
  typeIn(tl, $('h1',cover),start + .18)
  tl.from($('.overline',cover),{opacity:0, y:14, duration:.46, clearProps:'transform,opacity'},start + .12)
    .from($('.overline i',cover),{scaleX:0, transformOrigin:'left', duration:.62, clearProps:'transform,transformOrigin'},start + .15)
    .from($('.location',cover),{opacity:0,y:14,duration:.6,clearProps:'transform,opacity'},start+.34)
  const controls = $$('.pager > *, :scope > .photo .expand-button',cover)
  if (controls.length) tl.from(controls, {opacity:0,duration:.42,stagger:.045,clearProps:'opacity'},start+.28)
  return tl
}

// A small framing guide follows a mouse on the photograph. The cursor and
// the real project link stay native, including modified clicks and selection.
function framingGuide(signal) {
  const mouse = matchMedia('(hover:hover) and (pointer:fine) and (min-width: 880px)')
  const guide = layer('framing-guide',document.body)
  const tag = layer('mono',guide,'Read project ↗')
  const x = gsap.quickTo(guide,'x',{duration:.23,ease:'power3.out'})
  const y = gsap.quickTo(guide,'y',{duration:.23,ease:'power3.out'})
  const tl = gsap.timeline({paused:true})
    .fromTo(guide,{opacity:0,scale:.65},{opacity:1,scale:1,duration:.24,ease:'power3.out'})
    .fromTo(tag,{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0% 0 0)',duration:.3,ease:'power3.out'},.08)
  let visible = false
  function hide() {
    if (!visible) return
    visible = false
    tl.timeScale(2).reverse()
  }
  function move(event) {
    if (event.pointerType !== 'mouse' || !mouse.matches || !event.target.matches('.cover-link')) return hide()
    const {clientX, clientY} = event
    const {top,bottom} = event.target.getBoundingClientRect()
    if (clientX < 48 || clientX > innerWidth - 85 || clientY < top + 50 || clientY > bottom - 130) return hide()
    if (!visible) {
      x.tween.pause()
      y.tween.pause()
      gsap.set(guide,{x:clientX,y:clientY})
      tl.timeScale(1).play()
      visible = true
    } else {
      x(clientX)
      y(clientY)
    }
  }
  document.addEventListener('pointermove',move,{passive:true,signal})
  for (const event of ['pointerdown','keydown','blur','scroll','resize']) {
    window.addEventListener(event,hide,{passive:true,signal})
  }
  document.addEventListener('pointerleave',hide,{signal})
  signal.addEventListener('abort',() => {
    tl.kill()
    gsap.killTweensOf(guide)
    guide.remove()
  })
}

function archivePreview(signal) {
  const fine = matchMedia('(hover:hover) and (pointer:fine) and (min-width: 880px)')
  const plate = layer('preview-plate', document.body)
  const img = document.createElement('img')
  img.alt = ''
  plate.append(img)
  const label = layer('mono',plate)
  const x = gsap.quickTo(plate,'x',{duration:.34,ease:'power3.out'})
  const y = gsap.quickTo(plate,'y',{duration:.34,ease:'power3.out'})
  let active
  const closed = 'inset(100% 0% 0% 0%)'
  gsap.set(plate,{clipPath:closed})
  function hide() {
    if (!active) return
    active = null
    gsap.to(plate,{clipPath:closed,duration:.22,overwrite:'auto',ease:'power2.in'})
  }
  function move(event) {
    const row = event.target.closest('[data-preview]')
    if (!row || !fine.matches || event.pointerType === 'touch') return hide()
    const {top,bottom} = row.getBoundingClientRect()
    const height = plate.offsetHeight
    const left = gsap.utils.clamp(14,innerWidth - plate.offsetWidth - 14,event.clientX - plate.offsetWidth / 2)
    const above = top > height + $('.mast').offsetHeight + 10
    const pos = above ? top - height - 10 : Math.min(innerHeight - height - 10, bottom + 10)
    if (row === active) {
      x(left)
      y(pos)
      return
    }
    active = row
    x.tween.pause()
    y.tween.pause()
    gsap.set(plate,{x:left,y:pos,clipPath:closed})
    gsap.killTweensOf(plate,'clipPath')
    label.textContent = row.dataset.caption
    img.src = row.dataset.preview
    img.decode().then(() => {
      if (row !== active) return
      gsap.to(plate,{clipPath:'inset(0% 0% 0% 0%)',duration:.42,ease:'power3.out'})
      gsap.fromTo(img,{scale:1.16},{scale:1,duration:.65,ease:'power3.out',overwrite:true})
    }).catch(() => {})
  }
  document.addEventListener('pointermove',move,{signal,passive:true})
  document.addEventListener('pointerleave',hide,{signal})
  window.addEventListener('scroll',hide,{signal,passive:true})
  window.addEventListener('blur',hide,{signal})
  signal.addEventListener('abort', () => {
    gsap.killTweensOf([plate,img])
    plate.remove()
  })
}

export function mount() {
  const events = new AbortController()
  const {signal} = events
  const running = new Set()
  // Anime.js owns the small, staggered typographic beats. Each batch is
  // independent so opening search never interrupts a cover or scroll reveal.
  function rhythm(nodes, gap = 36, delay = 0) {
    if (!nodes.length) return
    const batch = animate(nodes,{
      opacity:[0,1], translateY:['12px','0px'],
      delay:stagger(gap,{start:delay}), duration:480, ease:'outQuart',
      onComplete: animation => {
        running.delete(animation)
        animation.revert()
      },
    })
    running.add(batch)
  }

  let coverTL
  let titleTL
  let cover = $('.cover')
  const title = $('main h1')
  // Do not cover an already readable page when the libraries arrive late.
  if (performance.now() < 1600 && scrollY < 10) {
    if (cover) coverTL = openCover(cover)
    else if (title) {
      titleTL = gsap.timeline()
      typeIn(titleTL,title,0)
      const image = $('article figure img')
      if (image) titleTL.from(image,{scale:1.08, duration:1.15, ease:'power3.out',clearProps:'transform'},0)
    }
    rhythm($$('.descriptor,.mast nav a,.mast .find,.mast .hamburger').filter(el => el.offsetWidth),38)
  }

  // Mark the current reading position without taking control of scroll.
  const line = layer('reading-position',$('.mast'))
  const mark = $('.mast .logo span')
  const rotate = gsap.quickSetter(mark,'rotation','deg')
  const progress = gsap.quickSetter(line,'scaleX')
  let raf = 0
  function paint() {
    raf = 0
    const fraction = gsap.utils.clamp(0,1,scrollY / Math.max(1,document.documentElement.scrollHeight-innerHeight))
    if (cover) cover.style.setProperty('--drift', `${Math.min(cover.offsetHeight, Math.max(0,scrollY)) * .16}px`)
    rotate(fraction * 180)
    progress(fraction)
  }
  function queuePaint() { raf ||= requestAnimationFrame(paint) }
  window.addEventListener('scroll',queuePaint,{signal,passive:true})
  window.addEventListener('resize',queuePaint,{signal,passive:true})
  paint()

  const observer = new IntersectionObserver(items => {
    const rows = []
    for (const item of items) {
      if (!item.isIntersecting) continue
      observer.unobserve(item.target)
      rows.push(item.target)
    }
    rhythm(rows, Math.min(60,300 / Math.max(rows.length,1)))
  },{rootMargin:'0px 0px -3% 0px'})
  function scan() {
    for (const el of $$('.entry,.edition,.reading > *, .subhead, .compare tbody tr, .foot-main > *, .filters')) {
      observer.observe(el)
    }
  }
  scan()
  if (cover) framingGuide(signal)
  archivePreview(signal)
  const dialogs = new Map()
  function resetDialog(dialog) {
    dialogs.get(dialog)?.revert()
    dialogs.delete(dialog)
  }
  function revealDialog(dialog, source) {
    resetDialog(dialog)
    const tl = gsap.timeline({defaults:{ease:'power3.out'}})
    dialogs.set(dialog,tl)
    if (source?.naturalWidth) {
      // Match the visible crop (object-fit: cover) to its exact region in
      // the full plate (object-fit: contain), including off-centre crops.
      const img = $('.viewer-media img', dialog)
      const rect = source.getBoundingClientRect()
      const bounds = source.parentElement.getBoundingClientRect()
      const {naturalWidth:w,naturalHeight:h} = source
      const {clientWidth:vw,clientHeight:vh} = img
      const from = Math.max(rect.width/w, rect.height/h)
      const to = Math.min(vw/w, vh/h)
      const [ox,oy] = getComputedStyle(source).objectPosition.split(' ').map(v => parseFloat(v)/100)
      const x = rect.left + (rect.width - w*from)*ox + w*from/2 - vw/2
      const y = rect.top + (rect.height - h*from)*oy + h*from/2 - vh/2
      const crop = [bounds.top,vw-bounds.right,vh-bounds.bottom,bounds.left].map(n => Math.max(0,n)+'px')
      tl.from($('.pan',dialog),{clipPath:`inset(${crop.join(' ')})`,duration:.56,clearProps:'clipPath'},0)
        .from(img,{scale:from/to,x,y,duration:.68,clearProps:'transform'},0)
        .from($$('button',dialog),{opacity:0,duration:.24,clearProps:'opacity'},.19)
    } else if (dialog.id === 'viewer') {
      tl.from($('.viewer-media',dialog),{scale:.94,opacity:0,duration:.42,clearProps:'transform,opacity'})
    } else {
      tl.from(dialog,{clipPath:'inset(0% 0% 100% 0%)',duration:.46,clearProps:'clipPath'})
      rhythm($$('nav a,form,.dialog-bar',dialog),42,50)
    }
  }

  return {
    revealDialog, resetDialog,
    finishDialog(dialog) { dialogs.get(dialog)?.progress(1) },
    revealResults: root => rhythm($$('a',root),28),
    finishCover() { coverTL?.progress(1) },
    turn(old,next,direction) {
      cover = next
      observer.disconnect()
      scan()
      coverTL = openCover(cover,old,direction)
      queuePaint()
    },
    dispose() {
      events.abort()
      observer.disconnect()
      cancelAnimationFrame(raf)
      coverTL?.progress(1)
      titleTL?.progress(1)
      cover?.style.removeProperty('--drift')
      dialogs.forEach((_,dialog) => resetDialog(dialog))
      for (const batch of running) batch.revert()
      running.clear()
      line.remove()
      gsap.set(mark,{clearProps:'transform'})
    },
  }
}
