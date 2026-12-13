import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { basename, dirname, resolve, sep } from 'node:path'
import type { Plugin, ViteDevServer } from 'vite'
import { oneLine } from '../src/core/problems.ts'
import { slideIdFromFile } from '../src/core/paths.ts'
import { stillOwner } from '../src/core/stills.ts'
import { handleComments } from './comments-api.ts'
import { addLabsrc } from './labsrc.ts'
import { themeScopeProblems } from './theme.ts'
import { deckRoots, displayPath, repoRoot, scanDecks } from './roots.ts'
import type { DeckEntry, DeckRoot } from './roots.ts'

const VIRTUAL = 'virtual:slidelab-decks'
const RESOLVED = `\0${VIRTUAL}`
/** Names, IDs and the like live in `<name>.private.json` next to the deck (kept out of git by the deck's repo). See docs/ARCHITECTURE.md. */
const PRIVATE = /\.private\.json$/
const DEDUPE = ['react', 'react-dom', 'three', '@react-three/fiber', 'gsap', 'katex']

export interface LabPluginOptions {
  only?: string[] // build only these decks (used by `lab build`)
  withPrivate?: boolean // a build that never leaves this computer may hold the private files (`lab present`)
}

/** Deck registry, source tags, dev-server API. */
export function labPlugin(options: LabPluginOptions = {}): Plugin {
  const roots: DeckRoot[] = deckRoots()
  const entries = (): DeckEntry[] => {
    const all = scanDecks(roots)
    if (!options.only) return all
    const missing = options.only.filter((id) => !all.some((d) => d.id === id))
    if (missing.length > 0) throw new Error(`No deck called ${missing.join(', ')}. Decks: ${all.map((d) => d.id).join(', ')}`)
    return all.filter((d) => options.only!.includes(d.id))
  }
  let isBuild = false
  let isReview = false // the copy `lab review` serves: source tags for the comment tools, and no slide that reads a private file
  // What was wrong with each file when the registry was last made (absolute path -> message). Empty when all is well.
  let problems = new Map<string, string>()
  let dev: ViteDevServer | null = null // checks always ask the browser's side (client), also when the server's own copy of the registry is being made

  /** Which of these deck, slide and theme files cannot be used, and why. In a build there is nothing to isolate: the build itself fails and names the file. */
  async function findProblems(env: unknown, all: DeckEntry[]): Promise<Map<string, string>> {
    const out = new Map<string, string>()
    if (isBuild || !isDevEnvironment(env)) return out
    const seen = new Set<string>()
    const files = all.flatMap((d) => [d.deckFile, ...(d.theme ? [d.theme] : []), ...d.slides])
    await Promise.all(
      files.map(async (f) => {
        const why = await problemWith(env, f, f, seen)
        if (why) out.set(f, why)
      }),
    )
    return out
  }

  /** Make Vite transform `file` and everything local it imports; the first failure is the answer. */
  async function problemWith(env: DevEnvironmentLike, file: string, root: string, seen: Set<string>): Promise<string | null> {
    if (seen.has(`${root}>${file}`)) return null
    seen.add(`${root}>${file}`)
    try {
      await env.transformRequest(file)
    } catch (e) {
      return explainTransformError(e, root, roots)
    }
    const mods = env.moduleGraph.getModulesByFile(file)
    for (const m of mods ?? []) {
      for (const dep of m.importedModules) {
        const f = dep.file
        if (!f || f.includes('node_modules') || dep.id?.startsWith('\0') || !f.startsWith('/')) continue
        if (!/\.(tsx?|jsx?|css)$/.test(f)) continue
        const why = await problemWith(env, f, root, seen)
        if (why) return why
      }
    }
    return null
  }

  return {
    name: 'slidelab',
    enforce: 'pre',

    config(_, env) {
      isBuild = env.command === 'build'
      isReview = isBuild && env.mode === 'review'
      return {
        ...(isReview ? { define: { __LAB_SLIDE_VERSIONS__: JSON.stringify(slideVersions(entries().map(withoutPrivateSlides))) } } : {}),
        resolve: { alias: { slidelab: resolve(repoRoot, 'src/index.ts') }, dedupe: DEDUPE },
        optimizeDeps: { include: ['react', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'three', '@react-three/fiber', 'gsap', 'katex'] },
        ssr: { noExternal: ['three', '@react-three/fiber'] }, // Node would load their CommonJS build and warn
        // What the lab itself writes (pictures, temp PDFs, exports) must not make open pages and running commands reload.
        server: { fs: { allow: [repoRoot, ...roots.map((r) => r.path)] }, watch: { ignored: ['**/.lab/**', '**/exports/**'] } },
      }
    },

    resolveId: (id) => (id === VIRTUAL ? RESOLVED : null),

    // The page asks the next build for this list, to see whether the slide on show is one of those that changed.
    generateBundle() {
      if (isReview) this.emitFile({ type: 'asset', fileName: 'slide-versions.json', source: JSON.stringify(slideVersions(entries().map(withoutPrivateSlides))) })
    },

    async load(id) {
      // A build is made to be given away: a private file is empty in it, whatever imports it.
      if (isBuild && !options.withPrivate && PRIVATE.test(id.split('?')[0]!)) return 'null'
      if (id !== RESOLVED) return null
      const raw = entries()
      const all = isReview ? raw.map(withoutPrivateSlides) : raw
      // Taken from the whole deck, before private slides are dropped: it is their ids that decide which pictures stay out.
      const stills = new Map(raw.map((d) => [d.id, stillFiles(d, isBuild)]))
      const found = await findProblems(dev?.environments.client, all)
      problems = found
      const q = JSON.stringify
      const lines: string[] = []
      const items: string[] = []
      all.forEach((d) => {
        const bad = (f: string) => found.get(f)
        // Nothing is imported statically: a file that fails to load must only break itself (see src/core/load.ts).
        // A built site is given to other people: no folder of this computer goes into it.
        const source = (sid: string, f: string) => `id: ${q(sid)}, file: ${q(displayPath(f, roots))}, absFile: ${q(isBuild ? displayPath(f, roots) : f)}, ${bad(f) ? `error: ${q(bad(f))}` : `load: () => import(${q(f)})`}`
        const slides = d.slides.map((f) => `{ ${source(slideIdFromFile(f), f)} }`)
        const themeError = d.theme ? bad(d.theme) : undefined
        if (d.theme && !themeError) lines.push(`import ${q(d.theme)}`)
        // Pictures of the 3D scenes (`lab stills`), imported only when a page without WebGL asks for one, so that a file that is gone cannot break the registry.
        const pictures = [...(stills.get(d.id) ?? [])].map(([name, file]) => `${q(name)}: () => import(${q(`${file}?url`)})`)
        items.push(
          `{ ${source(d.id, d.deckFile)}, root: ${q(d.root.name)}, rootPath: ${q(isBuild ? d.root.name : d.root.path)}${themeError ? `, themeError: ${q(themeError)}` : ''}${pictures.length ? `, stills: { ${pictures.join(', ')} }` : ''}, slides: [${slides.join(', ')}] }`,
        )
      })
      return `${lines.join('\n')}\nexport default [${items.join(',\n')}]\n`
    },

    transform(code, id) {
      const file = id.split('?')[0]!
      if (basename(file) === 'theme.css' && roots.some((r) => dirname(dirname(file)) === r.path)) {
        const deck = basename(dirname(file))
        const problems = themeScopeProblems(code, deck)
        if (problems.length > 0) {
          this.error(`${displayPath(file, roots)}: a deck's theme must only touch its own deck. Put its rules under .stage[data-deck='${deck}'].\n  ${problems.join('\n  ')}`)
        }
        return null
      }
      if (isBuild && !isReview) return null // source tags are for the comment tools only
      if (!/\.[jt]sx$/.test(file) || file.includes('node_modules')) return null
      const mine = file.startsWith(resolve(repoRoot, 'src') + sep) || roots.some((r) => file.startsWith(r.path + sep))
      return mine ? addLabsrc(code, file, displayPath(file, roots)) : null
    },

    // A file that has a problem (or had one a moment ago) is not in the module graph the way a good one is, so Vite's own
    // update would miss it. Make the registry again and reload the page: that is how a fix gets picked up, and how a new
    // problem shows up as a panel instead of an unseen error.
    async hotUpdate({ file, modules, server }) {
      if (this.environment.name !== 'client' || isBuild) return
      if (isStill(file) && roots.some((r) => file.startsWith(r.path + sep))) { // a picture was made again: nothing to reload, a page opened from now on has the new list
        forget(server)
        return []
      }
      if (!roots.some((r) => file.startsWith(r.path + sep)) || !/\.(tsx?|jsx?|css)$/.test(file)) return
      for (const m of modules) this.environment.moduleGraph.invalidateModule(m) // so that what follows reads the file as it is now
      const before = problems.size
      problems = await findProblems(server.environments.client, entries())
      if (before === 0 && problems.size === 0) return // nothing wrong, nothing was: normal hot update
      remake(server)
      return []
    },

    configureServer(server) {
      dev = server
      server.watcher.add(roots.map((r) => r.path))
      const refresh = (file: string) => {
        if (!roots.some((r) => file.startsWith(r.path + sep)) || !/(deck\.ts|\.tsx|theme\.css)$/.test(file)) return
        remake(server)
      }
      server.watcher.on('add', refresh).on('unlink', refresh)
      // Pictures come and go while `lab stills` runs, and pages in that very run must not reload under it: the list is made again for the next page.
      const onStill = (file: string) => { if (isStill(file) && roots.some((r) => file.startsWith(r.path + sep))) forget(server) }
      server.watcher.on('add', onStill).on('change', onStill).on('unlink', onStill)
      // Open pages hear about changes to a deck's comments, whoever made them (the page, the CLI, a git pull).
      const timers = new Map<string, NodeJS.Timeout>()
      const notify = (deck: string) => {
        clearTimeout(timers.get(deck))
        timers.set(deck, setTimeout(() => server.ws.send({ type: 'custom', event: 'lab:comments', data: { deck } }), 60))
      }
      const onFile = (file: string) => {
        const m = /([^/\\]+)[/\\]comments[/\\][^/\\]+\.(json|png)$/.exec(file)
        if (m && roots.some((r) => file.startsWith(r.path + sep))) notify(m[1]!)
      }
      server.watcher.on('add', onFile).on('change', onFile).on('unlink', onFile)
      server.middlewares.use('/__lab', (req, res) => {
        handle(server, req, res, notify).catch((e: unknown) => json(res, 500, { error: e instanceof Error ? e.message : String(e) }))
      })
    },
  }
}

/** The deck without the slides that read a `*.private.json` file. */
export function withoutPrivateSlides(deck: DeckEntry): DeckEntry {
  return { ...deck, slides: deck.slides.filter((f) => !isPrivateSlide(f)) }
}

/** For each slide a short text that changes when its picture can change: its own file and what it imports from the deck, the deck's theme, and SlideLab. */
export function slideVersions(decks: DeckEntry[]): Record<string, string> {
  const src = createHash('sha256')
  for (const e of readdirSync(resolve(repoRoot, 'src'), { recursive: true, withFileTypes: true }).sort((a, b) => (a.parentPath + a.name < b.parentPath + b.name ? -1 : 1))) if (e.isFile()) src.update(readFileSync(resolve(e.parentPath, e.name)))
  const framework = src.digest('hex')
  const out: Record<string, string> = {}
  for (const d of decks) {
    for (const slide of d.slides) {
      const files = new Set<string>()
      const add = (file: string) => {
        if (files.has(file) || !file.startsWith(d.dir + sep) || !existsSync(file) || !statSync(file).isFile()) return
        files.add(file)
        if (!/\.[jt]sx?$/.test(file)) return
        for (const m of readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) add(resolve(dirname(file), m[1]!))
      }
      for (const f of [slide, d.deckFile, ...(d.theme ? [d.theme] : [])]) add(f)
      const h = createHash('sha256').update(framework)
      for (const f of [...files].sort()) h.update(f.slice(d.dir.length)).update(readFileSync(f))
      out[`${d.id}/${slideIdFromFile(slide)}`] = h.digest('hex').slice(0, 12)
    }
  }
  return out
}

/** Forget the registry module (in the browser's graph and the server's). */
function forget(server: ViteDevServer): void {
  for (const env of Object.values(server.environments)) {
    const mod = env.moduleGraph.getModuleById(RESOLVED)
    if (mod) env.moduleGraph.invalidateModule(mod)
  }
}

/** Forget the registry module and have open pages start over. */
function remake(server: ViteDevServer): void {
  forget(server)
  server.ws.send({ type: 'full-reload' })
}

const isStill = (file: string) => /[\\/]stills[\\/][^\\/]+\.webp$/.test(file)

/** Does this slide read a `*.private.json` file? Then it is not for anybody else's eyes, and neither is a picture of it. */
export function isPrivateSlide(file: string): boolean {
  return /\.private\.json/.test(readFileSync(file, 'utf8'))
}

/**
 * The still pictures of a deck (`decks/<deck>/stills/<slide>.<step>.webp`, made by `lab stills`): file name without `.webp` -> file.
 * Only files that belong to a slide of the deck are listed (a leftover of a slide that is gone is never shipped). In a build, the
 * pictures of slides that read a private file are left out, whatever kind of build: they show what the private data made.
 */
export function stillFiles(deck: DeckEntry, build: boolean): Map<string, string> {
  const dir = resolve(deck.dir, 'stills')
  const out = new Map<string, string>()
  if (!existsSync(dir)) return out
  const ids = deck.slides.map(slideIdFromFile)
  const hidden = new Set(build ? deck.slides.filter(isPrivateSlide).map(slideIdFromFile) : [])
  for (const f of readdirSync(dir).sort()) {
    const owner = stillOwner(f, ids)
    if (owner === null) continue
    // A private slide "a" keeps out everything that starts "a.": a longer slide id such as "a.b" is kept out with it, never the other way round.
    if ([...hidden].some((h) => f.startsWith(`${h}.`))) continue
    out.set(f.slice(0, -'.webp'.length), resolve(dir, f))
  }
  return out
}

// What is used of Vite's dev environment: transforming a file as the browser would get it, and the module graph that results.
interface DevEnvironmentLike {
  transformRequest(url: string): Promise<unknown>
  moduleGraph: { getModulesByFile(file: string): Set<{ importedModules: Set<{ file: string | null; id: string | null }> }> | undefined }
}

function isDevEnvironment(env: unknown): env is DevEnvironmentLike {
  return typeof (env as DevEnvironmentLike | undefined)?.transformRequest === 'function'
}

/** What Vite says about a file it cannot transform, as one line that names the right file and place. */
export function explainTransformError(e: unknown, file: string, roots: DeckRoot[]): string {
  const err = e as { message?: string; id?: string; loc?: { file?: string; line?: number; column?: number } }
  const plain = String(err.message ?? e).replace(/\u001b\[[0-9;]*m/g, '')
  // oxc: "[PARSE_ERROR] <what>\n   ╭─[ path:line:col ]"
  const m = /\[([A-Z_]+)\]\s*([^\n]+)\n\s*╭─\[\s*(.+?):(\d+):(\d+)\s*\]/.exec(plain)
  const where = (abs: string, line?: number | string, col?: number | string) => `${abs === file ? '' : `${displayPath(abs, roots)} `}${line ? `(line ${line}${col ? `, column ${col}` : ''})` : ''}`.trim()
  if (m) {
    const bad = err.id && err.id.startsWith('/') ? err.id : resolve(repoRoot, m[3]!)
    return oneLine(`${m[2]} ${where(bad, m[4], m[5])}`)
  }
  const bad = err.loc?.file ?? err.id
  const first = plain.split('\n').find((l) => l.trim() !== '') ?? 'could not be transformed'
  return oneLine(`${first.replace(/^\[plugin:[^\]]+\]\s*/, '').replace(/ from "[^"]*"/, '')} ${bad && bad.startsWith('/') ? where(bad, err.loc?.line, err.loc?.column) : ''}`)
}

// ---- /__lab/api ----

function json(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify(body))
}

async function handle(server: ViteDevServer, req: IncomingMessage, res: ServerResponse, notify: (deck: string) => void): Promise<void> {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
  const route = url.pathname

  if (await handleComments(req, res, route, url.searchParams, `http://${req.headers.host}`, { notify, pictures: process.env.SLIDELAB_NO_PICTURES !== '1' })) return

  if (route === '/api/info') return json(res, 200, { root: repoRoot, pid: process.pid })

  if (route === '/api/decks') {
    const registry = await server.ssrLoadModule('/src/core/registry.ts')
    await (registry.loadRegistry as () => Promise<unknown>)()
    return json(res, 200, { root: repoRoot, decks: (registry.listDecks as () => unknown)() })
  }

  if (route === '/api/inspect') {
    const { inspectForApi } = await import('./api.ts')
    const origin = `http://${req.headers.host}`
    const q = url.searchParams
    const reports = await inspectForApi(origin, { deck: q.get('deck') ?? undefined, slide: q.get('slide') ?? '', step: q.get('step') ?? undefined })
    return json(res, 200, reports.length === 1 ? reports[0] : reports)
  }

  if (route.startsWith('/files/')) {
    const file = resolve(repoRoot, '.lab', decodeURIComponent(route.slice('/files/'.length)))
    if (!file.startsWith(resolve(repoRoot, '.lab') + sep) || !existsSync(file) || !statSync(file).isFile()) return json(res, 404, { error: 'not found' })
    res.setHeader('content-type', file.endsWith('.png') ? 'image/png' : 'application/json')
    createReadStream(file).pipe(res)
    return
  }
  json(res, 404, { error: `unknown endpoint ${route}` })
}
