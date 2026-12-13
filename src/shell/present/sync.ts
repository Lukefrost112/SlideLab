import { isPresenterWindow } from '../mode.ts'
import type { InkMsg } from './ink.ts'

// The audience window and the presenter window (and any other window on the same deck) talk through one BroadcastChannel.
// Every message carries its sender, so a window never reacts to its own. Only pairs with a presenter window talk: somebody who
// looks through the deck in a second tab must not move the show.

export const WINDOW_ID = `w${Math.random().toString(36).slice(2, 10)}`

export interface PosMsg { t: 'pos'; deck: string; slide: string; step: string; fresh?: boolean }
export interface ToolMsg { t: 'tool'; deck: string; tool: string | null; color: number; black: boolean }
/** A pointer moving over the slide, in stage pixels. `sid` names the stroke being drawn. */
export interface PtrMsg { t: 'ptr'; deck: string; phase: 'down' | 'move' | 'up' | 'hover' | 'leave'; x: number; y: number; p: number; sid: string }
export interface InkWire { t: 'ink'; deck: string; msg: InkMsg }
export interface HelloMsg { t: 'hello'; deck: string }
export type Wire = PosMsg | ToolMsg | PtrMsg | InkWire | HelloMsg
type Envelope = Wire & { from: string; presenter: boolean }

let channel: BroadcastChannel | null | undefined
const listeners = new Set<(m: Wire) => void>()

function open(): BroadcastChannel | null {
  if (channel !== undefined) return channel
  channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('slidelab')
  if (channel) {
    channel.onmessage = (e: MessageEvent<Envelope>) => {
      const m = e.data
      if (!m || m.from === WINDOW_ID || (!m.presenter && !isPresenterWindow)) return
      for (const fn of listeners) fn(m)
    }
  }
  return channel
}

/**
 * The relay (`lab present`) is a second road for the same messages: what this window sends also goes out through it, and what it brings
 * in is heard like a message from another window. It brings in only what paired devices and the laptop's windows sent.
 */
let relayOut: ((m: Wire) => void) | null = null
export function attachRelay(out: (m: Wire) => void): () => void {
  relayOut = out
  return () => {
    if (relayOut === out) relayOut = null
  }
}
export function deliver(m: Wire): void {
  for (const fn of listeners) fn(m)
}

export function send(m: Wire): void {
  open()?.postMessage({ ...m, from: WINDOW_ID, presenter: isPresenterWindow })
  relayOut?.(m)
}

export function listen(fn: (m: Wire) => void): () => void {
  open()
  listeners.add(fn)
  return () => listeners.delete(fn)
}
