import MagicString from 'magic-string'
import { parseSync } from 'oxc-parser'

// Adds labsrc="path:line:col" to every JSX element so any pixel can be traced to the line that draws it.

interface Node { type: string; start: number; end: number; [key: string]: unknown }

const NO_PROPS = new Set(['Fragment', 'React.Fragment']) // React logs an error for unknown props on these

export function addLabsrc(code: string, file: string, shown: string): { code: string; map: ReturnType<MagicString['generateMap']> } | null {
  const lang = file.endsWith('.tsx') ? 'tsx' : 'jsx'
  const { program, errors } = parseSync(file, code, { lang })
  if (errors.length > 0) return null // let the real compiler report the syntax error
  const lines = lineStarts(code)
  const s = new MagicString(code)
  let changed = false

  walk(program as unknown as Node, (n) => {
    if (n.type !== 'JSXOpeningElement') return
    const name = n.name as Node
    if (NO_PROPS.has(code.slice(name.start, name.end))) return
    const attrs = n.attributes as Node[]
    if (attrs.some((a) => a.type === 'JSXAttribute' && code.slice((a.name as Node).start, (a.name as Node).end) === 'labsrc')) return
    const after = (n.typeArguments ?? n.typeParameters) as Node | undefined
    const at = after ? after.end : name.end
    const { line, col } = position(lines, n.start)
    s.appendLeft(at, ` labsrc="${shown}:${line}:${col}"`)
    changed = true
  })
  return changed ? { code: s.toString(), map: s.generateMap({ hires: true, source: file, includeContent: true }) } : null
}

function walk(node: unknown, visit: (n: Node) => void): void {
  if (Array.isArray(node)) {
    for (const n of node) walk(n, visit)
  } else if (node && typeof node === 'object') {
    const n = node as Node
    if (typeof n.type === 'string') visit(n)
    for (const key of Object.keys(n)) if (key !== 'parent') walk(n[key], visit)
  }
}

function lineStarts(code: string): number[] {
  const starts = [0]
  for (let i = 0; i < code.length; i++) if (code[i] === '\n') starts.push(i + 1)
  return starts
}

function position(starts: number[], offset: number): { line: number; col: number } {
  let lo = 0
  let hi = starts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (starts[mid]! <= offset) lo = mid
    else hi = mid - 1
  }
  return { line: lo + 1, col: offset - starts[lo]! + 1 }
}
