import { useSyncExternalStore } from 'react'
import { decks } from '../../core/registry.ts'
import { currentRoute, navigate } from '../router.ts'
import { loadInk } from './ink.ts'
import { attachRelay, deliver } from './sync.ts'
import type { Wire } from './sync.ts'
import { inkOf, notifyInk, setToolFromElsewhere } from './toolState.ts'
import { parseSnapshot, parseWire } from './wire.ts'
import type { SnapshotMsg } from './wire.ts'

// The second road between windows, for `lab present`: a WebSocket to the small server that served this page. The laptop's windows
// join as `host`, a paired tablet or phone as `remote`. If the road breaks, nothing stops: the show goes on from the laptop, this
// side says "reconnecting" and tries again, and the snapshot it gets on joining brings it back to the current step and ink.

export type RelayStatus = 'off' | 'connecting' | 'online' | 'lost' | 'refused'

let status: RelayStatus = 'off'
let synced = false
const subs = new Set<() => void>()
const setStatus = (s: RelayStatus) => {
  status = s
  for (const fn of subs) fn()
}
export const getRelayStatus = (): RelayStatus => status
/** The relay has told this window where the show is (a device waits for this before it moves anything). */
export const relaySynced = (): boolean => synced

export function useRelayStatus(): RelayStatus {
  return useSyncExternalStore(
    (fn) => {
      subs.add(fn)
      return () => subs.delete(fn)
    },
    () => status,
  )
}

/** What a snapshot changes here. A device goes to the place of the show; a window of the laptop keeps its own place and only takes the ink. */
export function applySnapshot(s: SnapshotMsg, role: 'host' | 'remote'): void {
  const store = inkOf(s.deck)
  for (const [key, strokes] of Object.entries(s.ink)) if (strokes.length) store.apply({ t: 'add', key, strokes, undo: true })
  notifyInk()
  if (s.tool) setToolFromElsewhere(s.tool.tool as never, s.tool.color, s.tool.black)
  const r = currentRoute()
  // A device always follows the show. A window of the laptop only the first time and only if it has no slide on show yet
  // (it was opened on the overview): after that it keeps its own place.
  const first = role === 'remote' || !synced
  if (first && r.kind !== 'list') {
    const at = s.pos ?? (r.kind === 'slide' ? null : firstSlide(s.deck))
    if (at && (role === 'remote' || r.kind !== 'slide')) navigate({ kind: 'slide', deck: s.deck, slide: at.slide, step: at.step }, false, true)
  }
}

/** The laptop's windows tell the relay what is already drawn, so a device that joins late has it. */
function offerInk(ws: WebSocket, deck: string): void {
  for (const [key, strokes] of Object.entries(loadInk(deck))) {
    for (let i = 0; i < strokes.length; i += 20) ws.send(JSON.stringify({ t: 'ink', deck, msg: { t: 'add', key, strokes: strokes.slice(i, i + 20) } }))
  }
}

export function startRelay(deck: string, role: 'host' | 'remote'): () => void {
  let ws: WebSocket | null = null
  let stopped = false
  let online = false
  let retry = 0
  let timer = 0
  // Ink made while the road was down is kept and sent once it is back (the rest of what happened meanwhile comes in the snapshot).
  const pending: Wire[] = []
  const detach = attachRelay((m: Wire) => {
    if (!ws || ws.readyState !== WebSocket.OPEN || !online) {
      if (m.t === 'ink' && pending.length < 200) pending.push(m)
      return
    }
    if (m.t === 'ptr' && m.phase === 'move' && ws.bufferedAmount > 100_000) return // a slow road skips pointer moves instead of lagging
    ws.send(JSON.stringify(m))
  })
  const connect = () => {
    if (stopped) return
    setStatus(retry === 0 ? 'connecting' : 'lost')
    const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/relay`)
    ws = socket
    socket.onopen = () => socket.send(JSON.stringify({ t: 'auth', role }))
    socket.onmessage = (e) => {
      if (typeof e.data !== 'string' || e.data.length > 4_000_000) return
      let raw: unknown
      try {
        raw = JSON.parse(e.data)
      } catch {
        return
      }
      if ((raw as { t?: unknown })?.t === 'snapshot') {
        const s = parseSnapshot(raw, deck)
        if (!s) return
        applySnapshot(s, role)
        synced = true
        retry = 0
        online = true
        setStatus('online')
        // The laptop's windows say what they have and where they are (the relay may have missed it while the road was down).
        if (role === 'host') {
          offerInk(socket, deck)
          const r = currentRoute()
          if (r.kind === 'slide' && r.step) socket.send(JSON.stringify({ t: 'pos', deck, slide: r.slide, step: r.step }))
        }
        for (const m of pending.splice(0)) socket.send(JSON.stringify(m))
        return
      }
      const m = parseWire(raw, deck)
      if (m) deliver(m)
    }
    socket.onclose = (e) => {
      online = false
      if (ws === socket) ws = null
      if (stopped) return
      // 4401: not paired (the cookie is gone). Trying again will not help; the pairing page will.
      if (e.code === 4401 || e.code === 4403) return setStatus('refused')
      retry++
      setStatus('lost')
      timer = window.setTimeout(connect, Math.min(4000, 400 * 2 ** Math.min(retry, 4)))
    }
    socket.onerror = () => undefined // onclose follows
  }
  connect()
  return () => {
    stopped = true
    clearTimeout(timer)
    detach()
    ws?.close()
  }
}

/** A window opened on the overview (or a device that has just paired) goes to the first slide once the relay has said there is no place yet. */
export function firstSlide(deck: string): { slide: string; step: string } | null {
  const d = decks.find((x) => x.id === deck)
  const s = d?.slides[0]
  return s ? { slide: s.id, step: s.steps[0]!.id } : null
}
