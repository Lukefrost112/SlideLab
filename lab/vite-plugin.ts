import { createReadStream, existsSync, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { basename, dirname, resolve, sep } from 'node:path'
import type { Plugin, ViteDevServer } from 'vite'
import { slideIdFromFile } from '../src/core/paths.ts'
import { addLabsrc } from './labsrc.ts'
import { themeScopeProblems } from './theme.ts'
import { deckRoots, displayPath, repoRoot, scanDecks } from './roots.ts'
import type { DeckEntry, DeckRoot } from './roots.ts'

const VIRTUAL = 'virtual:slidelab-decks'
const RESOLVED = `\0${VIRTUAL}`
const DEDUPE = ['react', 'react-dom', 'three', '@react-three/fiber', 'gsap', 'katex']

export interface LabPluginOptions {
  only?: string[] // build only these decks (used by `lab build`)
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

  return {
    name: 'slidelab',
    enforce: 'pre',

    config(_, env) {
      isBuild = env.command === 'build'
      return {
        resolve: { alias: { slidelab: resolve(repoRoot, 'src/index.ts') }, dedupe: DEDUPE },
        optimizeDeps: { include: ['react', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'three', '@react-three/fiber', 'gsap', 'katex'] },
        ssr: { noExternal: ['three', '@react-three/fiber'] }, // Node would load their CommonJS build and warn
        server: { fs: { allow: [repoRoot, ...roots.map((r) => r.path)] } },
      }
    },

    resolveId: (id) => (id === VIRTUAL ? RESOLVED : null),

    load(id) {
      if (id !== RESOLVED) return null
      const lines: string[] = []
      const items: string[] = []
      entries().forEach((d, i) => {
        const q = JSON.stringify
        lines.push(`import deck${i} from ${q(d.deckFile)}`)
        if (d.theme) lines.push(`import ${q(d.theme)}`)
        const slides = d.slides.map((f, j) => {
          lines.push(`import slide${i}_${j} from ${q(f)}`)
          return `{ id: ${q(slideIdFromFile(f))}, file: ${q(displayPath(f, roots))}, absFile: ${q(f)}, def: slide${i}_${j} }`
        })
        items.push(`{ id: ${q(d.id)}, root: ${q(d.root.name)}, rootPath: ${q(d.root.path)}, def: deck${i}, slides: [${slides.join(', ')}] }`)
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
      if (isBuild) return null // source tags are for dev only
      if (!/\.[jt]sx$/.test(file) || file.includes('node_modules')) return null
      const mine = file.startsWith(resolve(repoRoot, 'src') + sep) || roots.some((r) => file.startsWith(r.path + sep))
      return mine ? addLabsrc(code, file, displayPath(file, roots)) : null
    },

    configureServer(server) {
      server.watcher.add(roots.map((r) => r.path))
      const refresh = (file: string) => {
        if (!roots.some((r) => file.startsWith(r.path + sep)) || !/(deck\.ts|\.tsx|theme\.css)$/.test(file)) return
        const mod = server.moduleGraph.getModuleById(RESOLVED)
        if (mod) server.moduleGraph.invalidateModule(mod)
        server.ws.send({ type: 'full-reload' })
      }
      server.watcher.on('add', refresh).on('unlink', refresh)
      server.middlewares.use('/__lab', (req, res) => {
        handle(server, req, res).catch((e: unknown) => json(res, 500, { error: e instanceof Error ? e.message : String(e) }))
      })
    },
  }
}

// ---- /__lab/api ----

function json(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify(body))
}

async function handle(server: ViteDevServer, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
  const route = url.pathname

  if (route === '/api/info') return json(res, 200, { root: repoRoot, pid: process.pid })

  if (route === '/api/decks') {
    const registry = await server.ssrLoadModule('/src/core/registry.ts')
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
