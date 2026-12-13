import { useSyncExternalStore } from 'react'
import { inkKey, InkStore, loadInk, saveInk } from './ink.ts'
import type { InkMsg, Stroke, ToolName } from './ink.ts'
import { listen, send } from './sync.ts'

// What the pointer tools are doing in this window, and the strokes of each deck. Windows tell each other through sync.ts, so the
// presenter window can pick the pen and the audience window draws with it.

export interface ToolState { tool: ToolName | null; color: number; black: boolean; help: boolean; jump: boolean; localChange: number }

let state: ToolState = { tool: null, color: 0, black: false, help: false, jump: false, localChange: 0 }
const subs = new Set<() => void>()
let deckOf = ''

function set(next: Partial<ToolState>, local: boolean): void {
  const bumped = local && ('tool' in next || 'color' in next || 'black' in next)
  state = { ...state, ...next, ...(bumped ? { localChange: state.localChange + 1 } : {}) }
  for (const fn of subs) fn()
  if (local && deckOf) send({ t: 'tool', deck: deckOf, tool: state.tool, color: state.color, black: state.black })
}

export const setTool = (tool: ToolName | null) => set({ tool }, true)
export const toggleTool = (tool: ToolName) => set({ tool: state.tool === tool ? null : tool }, true)
export const setColor = (color: number) => set({ color }, true)
export const toggleBlack = () => set({ black: !state.black }, true)
export const setBlack = (black: boolean) => set({ black }, true)
export const setHelp = (help: boolean) => set({ help }, false)
export const setJump = (jump: boolean) => set({ jump }, false)
export const getToolState = (): ToolState => state
/** A tool change that came from elsewhere (the relay's snapshot): shown here, not sent again. */
export const setToolFromElsewhere = (tool: ToolName | null, color: number, black: boolean) => set({ tool, color, black }, false)

export function useToolState(): ToolState {
  return useSyncExternalStore(
    (fn) => {
      subs.add(fn)
      return () => subs.delete(fn)
    },
    () => state,
  )
}

// ---- strokes ----

const stores = new Map<string, InkStore>()
const inkSubs = new Set<() => void>()
export const onInkChange = (fn: () => void): (() => void) => {
  inkSubs.add(fn)
  return () => inkSubs.delete(fn)
}
const changed = () => {
  for (const fn of inkSubs) fn()
}
export const notifyInk = changed

export function inkOf(deck: string): InkStore {
  let s = stores.get(deck)
  if (!s) {
    const all: Record<string, Stroke[]> = loadInk(deck)
    s = new InkStore((key, strokes) => {
      all[key] = strokes
      saveInk(deck, all)
    })
    for (const [k, v] of Object.entries(all)) s.load(k, v)
    stores.set(deck, s)
  }
  return s
}

/** A change made in this window: apply it, tell the other windows, redraw. */
export function inkLocal(deck: string, m: InkMsg): void {
  if (inkOf(deck).apply(m)) send({ t: 'ink', deck, msg: m })
  changed()
}

export function undoInk(deck: string): void {
  const m = inkOf(deck).undo()
  if (m) send({ t: 'ink', deck, msg: m })
  changed()
}

export function clearInk(deck: string, key: string): void {
  const m = inkOf(deck).clear(key)
  if (m) send({ t: 'ink', deck, msg: m })
  changed()
}

export { inkKey }

/** Start hearing the other windows about this deck. Safe to call again for the same deck. */
let installedFor = ''
export function installRemote(deck: string): void {
  deckOf = deck
  if (installedFor === deck) return
  installedFor = deck
  listen((m) => {
    if (m.t === 'tool' && m.deck === deck) set({ tool: m.tool as ToolName | null, color: m.color, black: m.black }, false)
    else if (m.t === 'ink' && m.deck === deck) {
      inkOf(deck).apply(m.msg)
      changed()
    }
  })
}
