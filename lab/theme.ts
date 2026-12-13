// A deck's theme.css is loaded into the page together with every other deck's, so the only thing that keeps decks apart
// is the selector. This refuses a theme that is not scoped to its own deck (a bare `.stage { ... }` or `:root { ... }`
// would restyle every deck).

const NESTS = new Set(['media', 'supports', 'container', 'layer']) // at-rules whose blocks hold more rules
const PLAIN = new Set(['font-face']) // at-rules that style nothing by themselves

/** A selector list cut at its own commas, not at those inside `:is(a, b)`. */
function selectors(list: string): string[] {
  const out = ['']
  let depth = 0
  for (const c of list) {
    if (c === '(') depth++
    else if (c === ')') depth--
    if (c === ',' && depth === 0) out.push('')
    else out[out.length - 1] += c
  }
  return out
}

/** What is wrong with `css` as the theme of `deck`; an empty list means it only touches that deck. */
export function themeScopeProblems(css: string, deck: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const scope = new RegExp(`\\[\\s*data-deck\\s*=\\s*(['"]?)${deck.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\1\\s*\\]`)
  const problems: string[] = []
  const blocks: ('rules' | 'declarations')[] = [] // what each open { ... } holds
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '{') {
      const prelude = text.slice(start, i).trim()
      const holdsRules = blocks.length === 0 || blocks.at(-1) === 'rules'
      const at = /^@([\w-]+)/.exec(prelude)?.[1]
      if (holdsRules && at) {
        if (!NESTS.has(at) && !PLAIN.has(at)) problems.push(`@${at} is global; keep it out of theme.css`)
      } else if (holdsRules && !selectors(prelude).every((s) => scope.test(s))) {
        problems.push(`"${prelude.replace(/\s+/g, ' ')}" is not scoped to this deck`)
      }
      blocks.push(at && NESTS.has(at) ? 'rules' : 'declarations')
      start = i + 1
    } else if (c === '}') {
      blocks.pop()
      start = i + 1
    } else if (c === ';') {
      start = i + 1
    }
  }
  return problems
}
