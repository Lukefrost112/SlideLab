import type { InkMsg, Stroke } from './ink.ts'
import type { Wire } from './sync.ts'

// Checking what arrives over the network. The relay and the pages both run every message through here: whatever does not
// fit is dropped, never repaired. Pure data, so it runs in Node (the relay) and in the browser (the pages) alike.

/** What a paired device may send: move through the deck, pick a tool, move the pointer, change the ink. Nothing else. */
export const DEVICE_TYPES: ReadonlySet<string> = new Set(['pos', 'tool', 'ptr', 'ink'])

export const MAX_FRAME = 256 * 1024 // bytes of one message
export const MAX_POINTS = 6000 // points of one stroke
export const MAX_STROKES_PER_MESSAGE = 60

const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/
const SID = /^[A-Za-z0-9._-]{1,64}$/
const KEY = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}\/[A-Za-z0-9][A-Za-z0-9._-]{0,79}\/[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/
const COLOR = /^#[0-9a-fA-F]{6}$/
const TOOLS = new Set(['laser', 'spotlight', 'pen', 'highlighter', 'eraser'])
const PHASES = new Set(['down', 'move', 'up', 'hover', 'leave'])

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const num = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi
const str = (x: unknown, re: RegExp): x is string => typeof x === 'string' && re.test(x)

function stroke(x: unknown): Stroke | null {
  if (!isObject(x)) return null
  const { id, tool, color, width, pts } = x
  if (!str(id, SID) || (tool !== 'pen' && tool !== 'highlighter') || !str(color, COLOR) || !num(width, 0.5, 200)) return null
  if (!Array.isArray(pts) || pts.length === 0 || pts.length % 3 !== 0 || pts.length > MAX_POINTS * 3) return null
  for (let i = 0; i < pts.length; i += 3) {
    if (!num(pts[i], -500, 2500) || !num(pts[i + 1], -500, 1600) || !num(pts[i + 2], 0, 1)) return null
  }
  return { id, tool, color, width, pts: pts.slice() as number[] }
}

export function parseInk(x: unknown): InkMsg | null {
  if (!isObject(x) || !str(x.key, KEY)) return null
  const undo = x.undo === true ? { undo: true as const } : {}
  if (x.t === 'add') {
    if (!Array.isArray(x.strokes) || x.strokes.length === 0 || x.strokes.length > MAX_STROKES_PER_MESSAGE) return null
    const strokes: Stroke[] = []
    for (const s of x.strokes) {
      const ok = stroke(s)
      if (!ok) return null
      strokes.push(ok)
    }
    return { t: 'add', key: x.key, strokes, ...undo }
  }
  if (x.t === 'remove') {
    if (!Array.isArray(x.ids) || x.ids.length === 0 || x.ids.length > 500 || !x.ids.every((i) => str(i, SID))) return null
    return { t: 'remove', key: x.key, ids: x.ids as string[], ...undo }
  }
  return null
}

/** A message from the network, copied field by field, or null. Extra fields are not passed on. */
export function parseWire(x: unknown, deck?: string): Wire | null {
  if (!isObject(x) || typeof x.t !== 'string' || !str(x.deck, ID)) return null
  if (deck !== undefined && x.deck !== deck) return null
  const d = x.deck
  switch (x.t) {
    case 'pos':
      return str(x.slide, ID) && str(x.step, ID) ? { t: 'pos', deck: d, slide: x.slide, step: x.step } : null
    case 'tool': {
      const tool = x.tool === null ? null : typeof x.tool === 'string' && TOOLS.has(x.tool) ? x.tool : undefined
      if (tool === undefined || !num(x.color, 0, 4) || !Number.isInteger(x.color) || typeof x.black !== 'boolean') return null
      return { t: 'tool', deck: d, tool, color: x.color, black: x.black }
    }
    case 'ptr':
      if (typeof x.phase !== 'string' || !PHASES.has(x.phase) || !num(x.x, -500, 2500) || !num(x.y, -500, 1600) || !num(x.p, 0, 1)) return null
      if (x.sid !== '' && !str(x.sid, SID)) return null
      return { t: 'ptr', deck: d, phase: x.phase as 'down', x: x.x, y: x.y, p: x.p, sid: x.sid as string }
    case 'ink': {
      const msg = parseInk(x.msg)
      return msg ? { t: 'ink', deck: d, msg } : null
    }
    case 'hello':
      return { t: 'hello', deck: d }
    default:
      return null
  }
}

/** What the relay tells a device that has just joined (or rejoined): where the show is, which tool, all the ink. */
export interface SnapshotMsg {
  t: 'snapshot'
  deck: string
  pos: { slide: string; step: string } | null
  tool: { tool: string | null; color: number; black: boolean } | null
  ink: Record<string, Stroke[]>
}

export function parseSnapshot(x: unknown, deck?: string): SnapshotMsg | null {
  if (!isObject(x) || x.t !== 'snapshot' || !str(x.deck, ID) || (deck !== undefined && x.deck !== deck)) return null
  let pos: SnapshotMsg['pos'] = null
  if (x.pos !== null && x.pos !== undefined) {
    const p = parseWire({ ...(x.pos as object), t: 'pos', deck: x.deck }, deck)
    if (!p || p.t !== 'pos') return null
    pos = { slide: p.slide, step: p.step }
  }
  let tool: SnapshotMsg['tool'] = null
  if (x.tool !== null && x.tool !== undefined) {
    const t = parseWire({ ...(x.tool as object), t: 'tool', deck: x.deck }, deck)
    if (!t || t.t !== 'tool') return null
    tool = { tool: t.tool, color: t.color, black: t.black }
  }
  const ink: Record<string, Stroke[]> = {}
  if (isObject(x.ink)) {
    for (const [key, list] of Object.entries(x.ink)) {
      if (!str(key, KEY) || !Array.isArray(list)) return null
      const strokes = list.map(stroke)
      if (strokes.some((s) => s === null)) return null
      ink[key] = strokes as Stroke[]
    }
  }
  return { t: 'snapshot', deck: x.deck, pos, tool, ink }
}
