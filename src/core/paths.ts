// Pure helpers for file names. No import.meta.glob here so Node and tests can use them.

/** "decks/ev/slides/010-title.tsx" -> "title" */
export function slideIdFromFile(file: string): string {
  const base = file.split('/').pop() ?? file
  return base.replace(/\.tsx$/, '').replace(/^\d+-/, '')
}

/** "/decks/ev/slides/010-title.tsx" -> "ev" */
export function deckIdFromFile(file: string): string {
  const m = /(?:^|\/)decks\/([^/]+)\//.exec(file)
  if (!m) throw new Error(`Not a deck file: ${file}`)
  return m[1]!
}

/** File-name order with numbers compared as numbers, so 20-a comes before 100-b. */
export function compareFiles(a: string, b: string): number {
  const pa = a.split(/(\d+)/)
  const pb = b.split(/(\d+)/)
  for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
    const x = pa[i]!
    const y = pb[i]!
    if (x === y) continue
    if (i % 2 === 1) return Number(x) - Number(y)
    return x < y ? -1 : 1
  }
  return pa.length - pb.length
}
