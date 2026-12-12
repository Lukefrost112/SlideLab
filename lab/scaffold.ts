import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import { LabError } from './errors.ts'
import { deckRoots, repoRoot, scanDecks } from './roots.ts'

const KEBAB = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/

function checkName(kind: string, name: string): void {
  if (!KEBAB.test(name)) throw new LabError(`Bad ${kind} name "${name}": use lower-case words joined by dashes, e.g. my-${kind}`)
}

const sentence = (name: string) => name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())

function slideSource(title: string): string {
  return `import { defineSlide, Frame } from 'slidelab'

export default defineSlide({
  title: '${title}',
  component: () => (
    <Frame title="${title}">
      <p style={{ margin: 0, fontSize: 'var(--text-body)' }}>Start here.</p>
    </Frame>
  ),
})
`
}

export function newSlide(deckId: string, name: string): string {
  checkName('slide', name)
  const deck = scanDecks(deckRoots()).find((d) => d.id === deckId)
  if (!deck) throw new LabError(`No deck "${deckId}". Create it with: npx lab new deck ${deckId}`)
  const dir = resolve(deck.dir, 'slides')
  mkdirSync(dir, { recursive: true })
  const files = readdirSync(dir)
  if (files.some((f) => f.replace(/^\d+-/, '').replace(/\.tsx$/, '') === name)) throw new LabError(`Deck ${deckId} already has a slide called ${name}`)
  const last = Math.max(0, ...files.map((f) => Number(/^(\d+)-/.exec(f)?.[1] ?? 0)))
  const file = resolve(dir, `${String(Math.floor(last / 10) * 10 + 10).padStart(3, '0')}-${name}.tsx`)
  writeFileSync(file, slideSource(sentence(name)))
  return file
}

export function newDeck(name: string, rootArg?: string): { dir: string; note?: string } {
  checkName('deck', name)
  const roots = deckRoots()
  const root = rootArg ? resolve(rootArg) : resolve(repoRoot, 'decks')
  if (scanDecks(roots).some((d) => d.id === name)) throw new LabError(`A deck called ${name} already exists`)
  const dir = resolve(root, name)
  if (existsSync(dir)) throw new LabError(`${dir} already exists`)
  mkdirSync(resolve(dir, 'slides'), { recursive: true })
  const title = sentence(name)
  writeFileSync(resolve(dir, 'deck.ts'), `import { defineDeck } from 'slidelab'\n\nexport default defineDeck({ title: '${title}' })\n`)
  writeFileSync(resolve(dir, 'theme.css'), `/* Token overrides for this deck. The base tokens are in src/theme.css. */\n.stage[data-deck='${name}'] {\n  --color-accent: #38bdf8;\n}\n`)
  writeFileSync(resolve(dir, 'slides/010-title.tsx'), slideSource(title))
  const known = roots.some((r) => r.path === root)
  const rel = relative(repoRoot, root) || '.'
  return { dir, note: known ? undefined : `This folder is not a deck root yet. Add it to slidelab.local.json:\n  { "deckRoots": ["${rel}"] }\nor start with SLIDELAB_DECKS=${root}` }
}
