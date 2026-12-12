// Reference formatting: pure functions. Authors are written "Family, G. H." (or an organisation name).

export interface Reference {
  id: string
  type?: 'article' | 'book' | 'web' | 'report' | 'conference'
  authors: string[]
  year: number | string
  title: string
  /** Journal, conference, site or report series. */
  venue?: string
  volume?: string | number
  issue?: string | number
  pages?: string
  publisher?: string
  url?: string
  doi?: string
}
export type RefStyle = 'apa' | 'ieee'
/** Formatted text in pieces, so italics survive without HTML. */
export type Seg = { text: string; italic?: boolean }

const family = (a: string) => (a.includes(',') ? a.split(',')[0]!.trim() : a.trim())
const initialsFirst = (a: string) => {
  if (!a.includes(',')) return a.trim()
  const [f, g] = a.split(',').map((s) => s.trim())
  return `${g} ${f}`
}
const dash = (p: string) => p.replace(/-+/g, '–')
const link = (r: Reference) => (r.doi ? `https://doi.org/${r.doi}` : r.url)

function joinApa(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  if (names.length === 2) return `${names[0]}, & ${names[1]}`
  return `${names.slice(0, -1).join(', ')}, & ${names.at(-1)}`
}
function joinIeee(names: string[]): string {
  if (names.length <= 2) return names.join(' and ')
  if (names.length > 6) return `${names[0]} et al.`
  return `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`
}
const end = (s: string) => (/[.?!]$/.test(s) ? s : s + '.')

export function formatApa(r: Reference): Seg[] {
  const segs: Seg[] = [{ text: `${end(joinApa(r.authors))} (${r.year}). ` }]
  const book = r.type === 'book' || r.type === 'report'
  segs.push(book ? { text: end(r.title), italic: true } : { text: end(r.title) })
  if (!book && r.venue) {
    segs.push({ text: ' ' }, { text: r.venue, italic: true })
    if (r.volume !== undefined) segs.push({ text: `, ` }, { text: String(r.volume), italic: true }, { text: r.issue !== undefined ? `(${r.issue})` : '' })
    if (r.pages) segs.push({ text: `, ${dash(r.pages)}` })
    segs.push({ text: '.' })
  } else if (r.publisher) segs.push({ text: ` ${end(r.publisher)}` })
  const l = link(r)
  if (l) segs.push({ text: ` ${l}` })
  return segs
}

export function formatIeee(r: Reference): Seg[] {
  const names = joinIeee(r.authors.map(initialsFirst))
  const book = r.type === 'book' || r.type === 'report'
  const segs: Seg[] = [{ text: `${names}, ` }]
  segs.push(book ? { text: r.title, italic: true } : { text: `“${r.title},”` })
  if (!book && r.venue) {
    segs.push({ text: ' ' }, { text: r.venue, italic: true })
    if (r.volume !== undefined) segs.push({ text: `, vol. ${r.volume}` })
    if (r.issue !== undefined) segs.push({ text: `, no. ${r.issue}` })
    if (r.pages) segs.push({ text: `, pp. ${dash(r.pages)}` })
    segs.push({ text: `, ${r.year}.` })
  } else {
    if (r.publisher) segs.push({ text: `, ${r.publisher}` })
    segs.push({ text: `, ${r.year}.` })
  }
  const l = link(r)
  if (l) segs.push({ text: ` ${l}` })
  return segs
}

/** The in-text mark: "(Family & Family, 2020)" for APA, "[3]" for IEEE (3 = position in the list). */
export function citeMark(r: Reference, index: number, style: RefStyle): string {
  if (style === 'ieee') return `[${index + 1}]`
  const names = r.authors.map(family)
  const who = names.length === 1 ? names[0] : names.length === 2 ? `${names[0]} & ${names[1]}` : `${names[0]} et al.`
  return `(${who}, ${r.year})`
}

/** APA lists are alphabetical; IEEE lists keep the order given. The in-text number is the position in the list shown. */
export function listOrder(refs: Reference[], style: RefStyle): Reference[] {
  return style === 'ieee' ? [...refs] : [...refs].sort((a, b) => family(a.authors[0] ?? a.title).localeCompare(family(b.authors[0] ?? b.title)) || String(a.year).localeCompare(String(b.year)))
}
