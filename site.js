// The live deck in the hero: one iframe, started on demand, stepped by the buttons through postMessage.
// No network requests besides the page's own files. Time is the deck's business, not this page's.
(() => {
  const config = JSON.parse(document.getElementById('site-config').textContent)
  const $ = (id) => document.getElementById(id)
  const live = document.querySelector('.live')
  const frame = $('frame'), go = $('go'), prev = $('prev'), next = $('next'), full = $('full'), pdf = $('pdf')
  const atEl = $('count-at'), ofEl = $('count-of'), where = $('live-where')
  let iframe = null
  let at = 0, of = 0

  where.textContent = config.hero.deck
  const heroPdf = config.pdfs.find((p) => p.deck === config.hero.deck)
  if (heroPdf) { pdf.href = heroPdf.href; pdf.hidden = false }

  function start() {
    if (iframe) return
    iframe = document.createElement('iframe')
    iframe.title = 'Live deck: ' + config.hero.deck
    iframe.setAttribute('allow', 'fullscreen')
    iframe.setAttribute('allowfullscreen', '')
    iframe.loading = 'lazy'
    iframe.src = config.hero.url
    frame.appendChild(iframe)
    live.classList.add('running')
  }

  function step(dir) {
    start()
    // The deck may still be loading; keep asking a few times until it listens.
    let tries = 0
    const send = () => {
      if (iframe.contentWindow) iframe.contentWindow.postMessage({ type: 'slidelab:step', dir }, '*')
    }
    if (of > 0) return send()
    const timer = setInterval(() => { tries++; if (of > 0 || tries > 40) clearInterval(timer); else send() }, 250)
  }

  addEventListener('message', (e) => {
    if (!iframe || e.source !== iframe.contentWindow) return
    const m = e.data
    if (!m || m.type !== 'slidelab:state' || typeof m.at !== 'number' || typeof m.of !== 'number') return
    at = m.at; of = m.of
    atEl.textContent = String(at)
    ofEl.textContent = String(of)
    prev.disabled = at <= 1
    next.disabled = at >= of
    where.textContent = m.deck + ' / ' + m.slide + ' / ' + m.step
    full.href = 'demo/#/' + [m.deck, m.slide, m.step].map(encodeURIComponent).join('/')
  })

  go.addEventListener('click', start)
  prev.addEventListener('click', () => step(-1))
  next.addEventListener('click', () => step(1))

  // Computers with a mouse start the deck at once. Phones wait for a tap, so a weak one is not loaded before it is asked to.
  const strong = matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)').matches
  const saving = navigator.connection && navigator.connection.saveData
  if (strong && !saving) {
    const begin = () => start()
    if ('requestIdleCallback' in window) requestIdleCallback(begin, { timeout: 1500 })
    else setTimeout(begin, 300)
  } else {
    go.hidden = false
  }
})()
