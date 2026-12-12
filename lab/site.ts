import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { homedir } from 'node:os'
import { buildDecks } from './build.ts'
import { LabError } from './errors.ts'
import { deckRoots, repoRoot, scanDecks } from './roots.ts'

// The demo website: the landing page in site/ in front of the built decks (under demo/). One static folder, relative paths only,
// so it works from any sub-path.

/**
 * The deck that runs live in the page, and the slide it opens on. Change it here and nowhere else, then replace site/img/hero.webp
 * with a picture of that slide (it is shown until the visitor starts the live deck, and where the deck cannot run).
 * Until the showcase deck has no placeholders left, the stand-in is demo-effects.
 */
export const HERO = { deck: 'demo-effects', slide: 'title' } as const

/** Decks built when `--decks` is not given: the showcase if it exists, then the two demos. Only those that exist. */
export const DEFAULT_DECKS = ['showcase', 'demo-components', 'demo-effects'] as const

/** Font files the landing page uses, from the installed @fontsource packages (node_modules/@fontsource/<pkg>/files/<file>). */
export const FONT_FILES = [
  ['archivo', 'archivo-latin-400-normal.woff2'],
  ['archivo', 'archivo-latin-700-normal.woff2'],
  ['archivo', 'archivo-latin-800-normal.woff2'],
  ['jetbrains-mono', 'jetbrains-mono-latin-400-normal.woff2'],
  ['jetbrains-mono', 'jetbrains-mono-latin-700-normal.woff2'],
] as const

export const CONFIG_PLACEHOLDER = '__SITE_CONFIG__'
export const HERO_URL_PLACEHOLDER = '__HERO_URL__'
const NOINDEX = '<meta name="robots" content="noindex">'

/** Which decks to build: the requested ones (all must exist), or the defaults that exist. Always includes the hero deck. */
export function resolveSiteDecks(requested: string[] | undefined, available: string[], hero: string = HERO.deck): string[] {
  const unique = (xs: readonly string[]) => [...new Set(xs)]
  if (requested) {
    const missing = requested.filter((d) => !available.includes(d))
    if (missing.length > 0) throw new LabError(`No deck ${missing.join(', ')}. Decks: ${available.join(', ')}`)
    const ids = unique(requested)
    if (!ids.includes(hero)) throw new LabError(`The live deck on the page is "${hero}", so --decks must include it (or change HERO in lab/site.ts).`)
    return ids
  }
  const ids = unique(DEFAULT_DECKS.filter((d) => available.includes(d)))
  if (!ids.includes(hero)) throw new LabError(`Deck "${hero}" (the live deck on the page) does not exist. Decks: ${available.join(', ')}`)
  return ids
}

/** Address of a deck, or of a slide in it, relative to the landing page. Hash routes, so the decks need no server rules. */
export function deckUrl(deck: string, slide?: string, step?: string): string {
  const parts = [deck, ...(slide ? [slide, ...(step ? [step] : [])] : [])].map(encodeURIComponent)
  return `demo/#/${parts.join('/')}`
}

export interface SiteConfig {
  decks: string[]
  hero: { deck: string; slide: string; url: string }
  /** One entry per built deck that has exports/<deck>.pdf. `href` is relative to the landing page. */
  pdfs: { deck: string; href: string }[]
}

export function siteConfig(decks: string[], pdfDecks: string[], hero: { deck: string; slide: string } = HERO): SiteConfig {
  return {
    decks,
    hero: { ...hero, url: deckUrl(hero.deck, hero.slide) },
    pdfs: decks.filter((d) => pdfDecks.includes(d)).map((deck) => ({ deck, href: `exports/${encodeURIComponent(deck)}.pdf` })),
  }
}

/** Puts the configuration into the page. `<` is escaped so that no deck name can close the script tag. */
export function injectConfig(html: string, config: SiteConfig): string {
  if (!html.includes(CONFIG_PLACEHOLDER)) throw new LabError(`site/index.html has no ${CONFIG_PLACEHOLDER} to fill in.`)
  return html.replaceAll(HERO_URL_PLACEHOLDER, config.hero.url).replace(CONFIG_PLACEHOLDER, () => JSON.stringify(config).replace(/</g, '\\u003c'))
}

/** The unlisted site must not be indexed: adds the robots meta tag to a page that lacks it. */
export function addNoindex(html: string): string {
  if (/<meta[^>]+name=["']robots["']/i.test(html)) return html
  if (!/<head[^>]*>/i.test(html)) throw new LabError('A page without <head> cannot be marked noindex.')
  return html.replace(/<head[^>]*>/i, (m) => `${m}\n    ${NOINDEX}`)
}

/** The output folder is emptied before the build: refuse anything that is, or holds, the repository, the home folder or the site source. */
export function checkOutDir(out: string, root: string = repoRoot, home: string = homedir()): string {
  const abs = resolve(out)
  const holds = (outer: string, inner: string) => inner === outer || inner.startsWith(outer.endsWith(sep) ? outer : outer + sep)
  if (abs === resolve('/') || holds(abs, root) || holds(abs, resolve(home))) throw new LabError(`Refusing to empty ${abs}: it contains the repository or the home folder. Use a folder like dist/site.`)
  if (holds(join(root, 'site'), abs) || holds(join(root, 'src'), abs) || holds(join(root, 'decks'), abs) || holds(join(root, 'lab'), abs)) {
    throw new LabError(`Refusing to empty ${abs}: it is inside the source. Use a folder like dist/site.`)
  }
  return abs
}

export interface SiteReport { out: string; decks: string[]; hero: string; pdfs: string[] }

export async function buildSite(options: { decks?: string[]; out?: string } = {}): Promise<SiteReport> {
  const available = scanDecks(deckRoots()).map((d) => d.id)
  const decks = resolveSiteDecks(options.decks, available)
  const out = checkOutDir(options.out ?? join(repoRoot, 'dist', 'site'))
  const src = join(repoRoot, 'site')
  if (!existsSync(join(src, 'index.html'))) throw new LabError(`site/index.html not found in ${repoRoot}`)

  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })
  await buildDecks(decks, join(out, 'demo'))
  const demoIndex = join(out, 'demo', 'index.html')
  writeFileSync(demoIndex, addNoindex(readFileSync(demoIndex, 'utf8')))

  cpSync(src, out, { recursive: true, filter: (p) => !p.endsWith('index.html') || dirname(p) !== src })
  mkdirSync(join(out, 'fonts'), { recursive: true })
  for (const [pkg, file] of FONT_FILES) {
    const from = join(repoRoot, 'node_modules', '@fontsource', pkg, 'files', file)
    if (!existsSync(from)) throw new LabError(`Font file missing: ${relative(repoRoot, from)}. Run npm install.`)
    copyFileSync(from, join(out, 'fonts', file))
  }

  const pdfDecks = decks.filter((d) => existsSync(join(repoRoot, 'exports', `${d}.pdf`)))
  if (pdfDecks.length > 0) mkdirSync(join(out, 'exports'), { recursive: true })
  for (const d of pdfDecks) copyFileSync(join(repoRoot, 'exports', `${d}.pdf`), join(out, 'exports', `${d}.pdf`))

  const html = readFileSync(join(src, 'index.html'), 'utf8')
  writeFileSync(join(out, 'index.html'), addNoindex(injectConfig(html, siteConfig(decks, pdfDecks))))
  return { out, decks, hero: HERO.deck, pdfs: pdfDecks }
}
