import { LabError } from './errors.ts'
import { deckRoots, repoRoot, scanDecks } from './roots.ts'

/** A static site holding only these decks, with relative paths, written to `out` (which is emptied first). Used by `lab build`, `lab site`, `lab present` and `lab review`. `withPrivate` keeps the content of `*.private.json` files, which every other build empties. */
export async function buildDecks(ids: string[], out: string, o: { withPrivate?: boolean; mode?: 'production' | 'review' } = {}): Promise<void> {
  const known = scanDecks(deckRoots()).map((d) => d.id)
  const missing = ids.filter((i) => !known.includes(i))
  if (missing.length > 0) throw new LabError(`No deck ${missing.join(', ')}. Decks: ${known.join(', ')}`)
  process.env.SLIDELAB_ONLY = ids.join(',')
  process.env.SLIDELAB_PRIVATE = o.withPrivate ? '1' : ''
  const { build: viteBuild } = await import('vite')
  try {
    await viteBuild({ root: repoRoot, base: './', mode: o.mode ?? 'production', logLevel: 'warn', build: { outDir: out, emptyOutDir: true } })
  } catch {
    // A site is not made around a file that does not load (unlike the dev server, which shows it as a panel). Vite has printed which file and why.
    throw new LabError('The build failed: a deck file does not load (see above). `npx lab list` shows each broken file.')
  }
}
