import type { Browser, BrowserContext, Page } from 'playwright'
import type { SlideProbe } from '../src/core/types.ts'

// One browser page that shows slides as stills (manual clock, no UI) and reports what it saw.

export interface Message { type: string; text: string }

export interface Session {
  page: Page
  goto(deck: string, slide: string, step: string): Promise<number> // ms until ready
  probe(): Promise<SlideProbe>
  png(): Promise<Buffer>
  takeConsole(): Message[]
  failedRequests: string[] // urls that did not load, including blocked outside requests
  blockedOutside: string[]
  close(): Promise<void>
}

const LOCAL = /^(https?|wss?):\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/

export async function openSession(browser: Browser, baseUrl: string, scale = 1): Promise<Session> {
  const context: BrowserContext = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: scale })
  const page = await context.newPage()
  let messages: Message[] = []
  const failedRequests: string[] = []
  const blockedOutside: string[] = []

  // Slides must work offline, so anything outside localhost is a bug that we refuse and report.
  await context.route('**/*', (route) => {
    const url = route.request().url()
    if (LOCAL.test(url) || /^(data|blob):/.test(url)) return route.continue()
    blockedOutside.push(url)
    return route.abort()
  })
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return
    if (m.text().startsWith('Failed to load resource')) return // reported as a failed asset instead
    if (m.text().startsWith('THREE.Clock: This module has been deprecated')) return // react-three-fiber's own, not the slide's
    messages.push({ type: m.type(), text: m.text() })
  })
  page.on('pageerror', (e) => messages.push({ type: 'error', text: e.message }))
  watchRequests(page, failedRequests, blockedOutside)

  let loaded = false
  async function load() {
    await page.goto(`${baseUrl}/?mode=still`)
    await page.waitForFunction(() => typeof window.__lab !== 'undefined', undefined, { timeout: 30000 })
    loaded = true
  }

  return {
    page,
    failedRequests,
    blockedOutside,
    async goto(deck, slide, step) {
      const t0 = Date.now()
      for (let attempt = 0; ; attempt++) {
        try {
          if (!loaded) await load()
          await page.evaluate(([s, st]) => window.__lab.goto(s!, st), [`${deck}/${slide}`, step])
          return Date.now() - t0
        } catch (e) {
          // Vite reloads the page once if it finds a dependency late; start over after that.
          if (attempt < 2 && /context was destroyed|Target.*closed|navigation/i.test(String(e))) loaded = false
          else throw cleanError(e)
        }
      }
    },
    probe: () => page.evaluate(() => window.__lab.probe()),
    png: () => page.screenshot({ type: 'png' }),
    takeConsole() {
      const m = messages
      messages = []
      return m
    },
    close: () => context.close(),
  }
}

/** A request that ends with "aborted" was cancelled by the page itself (a reload, a navigation), not refused by the server. */
export const isAbort = (errorText: string | undefined) => /ERR_ABORTED|aborted|cancel/i.test(errorText ?? '')

/**
 * Collect urls that failed to load. A full page reload (Vite does one when it finds a new dependency, or after a file
 * change) cancels the requests still in flight, and starts a new document: neither may leave a false asset-failed behind.
 */
export function watchRequests(page: Pick<Page, 'on' | 'mainFrame'>, failed: string[], blocked: string[]): void {
  page.on('request', (r) => {
    // A new document: what the old one had in flight or failed is not this slide's business.
    if (r.isNavigationRequest() && r.frame() === page.mainFrame()) {
      failed.length = 0
      blocked.length = 0
    }
  })
  page.on('requestfailed', (r) => {
    if (!isAbort(r.failure()?.errorText)) failed.push(r.url())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) failed.push(r.url())
  })
}

function cleanError(e: unknown): Error {
  const msg = e instanceof Error ? e.message : String(e)
  return new Error(msg.replace(/^page\.evaluate: (Error: )?/, '').split('\n')[0]!)
}

// ---- hiding text: the contrast backdrop and the PDF picture layer both need "the slide without its letters" ----

/** Make live text invisible. Elements inside data-pdf="picture" keep theirs when `keepPicture` is set. */
export async function hideText(page: Page, keepPicture = false): Promise<void> {
  await page.evaluate((keep) => {
    // Gradient text is painted by its background, so the background has to go too.
    for (const el of document.querySelectorAll<HTMLElement>('.slide *')) {
      const cs = getComputedStyle(el)
      if (cs.getPropertyValue('-webkit-background-clip') === 'text') el.setAttribute('data-lab-cliptext', '')
    }
    const scope = keep ? ':not([data-pdf="picture"], [data-pdf="picture"] *)' : ''
    const style = document.createElement('style')
    style.id = 'lab-hide-text'
    style.textContent = `.slide *${scope} { -webkit-text-fill-color: transparent !important; text-shadow: none !important; }
      .slide [data-lab-cliptext]${scope} { background: none !important; }`
    document.head.append(style)
  }, keepPicture)
}

export async function showText(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.getElementById('lab-hide-text')?.remove()
    for (const el of document.querySelectorAll('[data-lab-cliptext]')) el.removeAttribute('data-lab-cliptext')
  })
}
