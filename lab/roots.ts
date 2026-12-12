import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, delimiter, relative, resolve, sep } from 'node:path'
import { compareFiles } from '../src/core/paths.ts'

// Deck roots: the built-in decks/ plus folders named in slidelab.local.json and in SLIDELAB_DECKS.

export const repoRoot = resolve(import.meta.dirname, '..')

export interface DeckRoot { path: string; name: string }

export interface DeckEntry {
  id: string
  root: DeckRoot
  dir: string
  deckFile: string
  theme?: string
  slides: string[] // absolute, in file-name order
}

export function deckRoots(): DeckRoot[] {
  const paths = [resolve(repoRoot, 'decks')]
  const local = resolve(repoRoot, 'slidelab.local.json')
  if (existsSync(local)) {
    const roots: unknown = JSON.parse(readFileSync(local, 'utf8')).deckRoots ?? []
    if (!Array.isArray(roots)) throw new Error('slidelab.local.json: "deckRoots" must be a list of folders')
    paths.push(...roots.map((r) => resolve(repoRoot, String(r))))
  }
  for (const p of (process.env.SLIDELAB_DECKS ?? '').split(delimiter)) if (p) paths.push(resolve(p))
  const unique = [...new Set(paths)]
  for (const p of unique.slice(1)) if (!existsSync(p)) throw new Error(`Deck root not found: ${p}`)
  return unique.filter(existsSync).map((path) => ({ path, name: basename(path) }))
}

export function scanDecks(roots: DeckRoot[]): DeckEntry[] {
  const out: DeckEntry[] = []
  for (const root of roots) {
    for (const id of readdirSync(root.path).sort()) {
      const dir = resolve(root.path, id)
      const deckFile = resolve(dir, 'deck.ts')
      if (!statSync(dir).isDirectory() || !existsSync(deckFile)) continue
      const clash = out.find((d) => d.id === id)
      if (clash) throw new Error(`Deck "${id}" exists in two roots: ${clash.dir} and ${dir}. Rename one.`)
      const slidesDir = resolve(dir, 'slides')
      const slides = existsSync(slidesDir) ? readdirSync(slidesDir).filter((f) => f.endsWith('.tsx')).sort(compareFiles).map((f) => resolve(slidesDir, f)) : []
      const theme = resolve(dir, 'theme.css')
      out.push({ id, root, dir, deckFile, theme: existsSync(theme) ? theme : undefined, slides })
    }
  }
  return out
}

/** Path shown to people and agents: repo-relative for built-ins, "<root folder>/<deck>/..." for external decks. */
export function displayPath(abs: string, roots: DeckRoot[]): string {
  const inside = (base: string) => abs === base || abs.startsWith(base + sep)
  const root = roots.find((r) => inside(r.path))
  if (root) return `${root.name}/${relative(root.path, abs).split(sep).join('/')}`
  if (inside(repoRoot)) return relative(repoRoot, abs).split(sep).join('/')
  return abs
}
