import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { InkStore } from '../src/shell/present/ink.ts'
import type { Stroke } from '../src/shell/present/ink.ts'
import { DEVICE_TYPES, MAX_FRAME, parseWire } from '../src/shell/present/wire.ts'
import type { SnapshotMsg } from '../src/shell/present/wire.ts'
import type { Wire } from '../src/shell/present/sync.ts'

// `lab present`: who may join (pairing, host and origin checks) and what the relay does with messages (check, remember, pass on).
// No sockets in here, so all of it is tested without a network.

// ---- addresses ----

export const isLoopback = (addr: string | undefined): boolean => !!addr && (addr === '::1' || addr === '127.0.0.1' || addr.startsWith('127.') || addr === '::ffff:127.0.0.1')

/** The names a request may use for this server. Anything else (DNS rebinding, a page on another site) is refused. */
export function allowedHosts(port: number, lanAddresses: string[]): Set<string> {
  const names = ['127.0.0.1', 'localhost', '[::1]', ...lanAddresses]
  return new Set(names.map((n) => `${n}:${port}`))
}

/** A page that was served by this server sends `Origin: http://<the host it asked>`; a page of another site does not. */
export const sameOrigin = (origin: string | undefined, host: string | undefined): boolean => !!origin && !!host && origin === `http://${host}`

// ---- pairing ----

export const TRIES = 5
export const LOCK_MS = 60_000

export type PairResult = { ok: true; token: string; next: string } | { ok: false; reason: 'wrong' | 'locked'; retryAfter: number; left: number }

const digits = (): string => String(randomInt(0, 1_000_000)).padStart(6, '0')

/** A one-time code. A device that gives it gets a random token and can come back by itself. Five wrong codes lock pairing for a minute. */
export class Pairing {
  code: string
  private tokens = new Set<string>()
  private wrong = 0
  private lockedUntil = 0
  private now: () => number
  private makeCode: () => string
  constructor(o: { now?: () => number; code?: () => string } = {}) {
    this.now = o.now ?? Date.now
    this.makeCode = o.code ?? digits
    this.code = this.makeCode()
  }

  try(guess: unknown): PairResult {
    const t = this.now()
    if (t < this.lockedUntil) return { ok: false, reason: 'locked', retryAfter: Math.ceil((this.lockedUntil - t) / 1000), left: 0 }
    const a = Buffer.from(typeof guess === 'string' ? guess.trim() : '')
    const b = Buffer.from(this.code)
    if (a.length === b.length && timingSafeEqual(a, b)) {
      const token = randomBytes(24).toString('hex')
      this.tokens.add(token)
      this.wrong = 0
      this.code = this.makeCode() // used: the next device gets a new one
      return { ok: true, token, next: this.code }
    }
    this.wrong++
    if (this.wrong >= TRIES) {
      this.wrong = 0
      this.lockedUntil = t + LOCK_MS
      return { ok: false, reason: 'locked', retryAfter: LOCK_MS / 1000, left: 0 }
    }
    return { ok: false, reason: 'wrong', retryAfter: 0, left: TRIES - this.wrong }
  }

  has(token: unknown): boolean {
    if (typeof token !== 'string' || token.length !== 48) return false
    for (const t of this.tokens) if (t.length === token.length && timingSafeEqual(Buffer.from(t), Buffer.from(token))) return true
    return false
  }

  get paired(): number {
    return this.tokens.size
  }
}

export function cookieToken(header: string | undefined): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const [k, v] = part.trim().split('=')
    if (k === 'lab_token' && v) return v
  }
  return undefined
}

// ---- relay ----

export interface Client {
  id: string
  role: 'host' | 'remote'
  send(text: string): void
  /** Bytes still waiting to go out to this client. */
  queued(): number
  close(code: number, reason: string): void
}

const SLOW = 1_000_000
const GONE = 16_000_000
const MAX_POINTS_KEPT = 1_500_000
const MAX_KEYS = 5000 // slides and steps that hold ink
const PER_SECOND = 2500

/**
 * Keeps where the show is, the tool and the ink, passes messages on, and tells a client that joins what it missed.
 * Windows of the laptop (`host`) reach the devices (`remote`); a device reaches the laptop and the other devices.
 * Windows of the laptop already hear each other through the browser, so the relay does not send them each other's messages again.
 */
export class Relay {
  readonly deck: string
  private clients = new Map<string, Client>()
  private pos: Extract<Wire, { t: 'pos' }> | null = null
  private tool: Extract<Wire, { t: 'tool' }> | null = null
  private ink = new InkStore()
  private points = 0
  private rate = new Map<string, { second: number; n: number }>()
  private now: () => number
  constructor(deck: string, now: () => number = Date.now) {
    this.deck = deck
    this.now = now
  }

  get size(): number {
    return this.clients.size
  }

  join(c: Client): void {
    this.clients.set(c.id, c)
    c.send(JSON.stringify(this.snapshot()))
  }

  leave(id: string): void {
    this.clients.delete(id)
    this.rate.delete(id)
  }

  snapshot(): SnapshotMsg {
    const ink: Record<string, Stroke[]> = {}
    for (const key of this.keys) ink[key] = this.ink.get(key)
    return {
      t: 'snapshot',
      deck: this.deck,
      pos: this.pos ? { slide: this.pos.slide, step: this.pos.step } : null,
      tool: this.tool ? { tool: this.tool.tool, color: this.tool.color, black: this.tool.black } : null,
      ink,
    }
  }
  private keys = new Set<string>()

  /** One message from a client. Returns what was done with it, for tests and the log. */
  message(from: Client, text: string): 'dropped' | 'passed' | 'refused' {
    if (text.length > MAX_FRAME) {
      from.close(1009, 'message too big')
      return 'refused'
    }
    const sec = Math.floor(this.now() / 1000)
    const r = this.rate.get(from.id)
    if (!r || r.second !== sec) this.rate.set(from.id, { second: sec, n: 1 })
    else if (++r.n > PER_SECOND) return 'dropped'
    let raw: unknown
    try {
      raw = JSON.parse(text)
    } catch {
      return 'dropped'
    }
    const m = parseWire(raw, this.deck)
    if (!m) return 'dropped'
    if (from.role === 'remote' && !DEVICE_TYPES.has(m.t)) return 'refused'
    if (m.t === 'pos') this.pos = m
    else if (m.t === 'tool') this.tool = m
    else if (m.t === 'ink') {
      const add = m.msg.t === 'add' ? m.msg.strokes.reduce((n, s) => n + s.pts.length / 3, 0) : 0
      if (add > 0 && (this.points + add > MAX_POINTS_KEPT || (!this.keys.has(m.msg.key) && this.keys.size >= MAX_KEYS))) return 'dropped'
      if (this.ink.apply({ ...m.msg, undo: true })) {
        this.points += add
        this.keys.add(m.msg.key)
      }
    }
    const out = JSON.stringify({ ...m, from: from.id })
    for (const c of this.clients.values()) {
      if (c === from || (from.role === 'host' && c.role === 'host')) continue
      if (c.queued() > GONE) c.close(1013, 'too slow')
      else if (c.queued() > SLOW && m.t === 'ptr') continue // a slow device skips pointer moves rather than lag behind
      else c.send(out)
    }
    return 'passed'
  }
}
