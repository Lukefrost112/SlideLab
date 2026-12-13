import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { accept, acceptKey, frame, parse } from '../../lab/remote-ws.ts'
import { allowedHosts, cookieToken, isLoopback, LOCK_MS, Pairing, Relay, sameOrigin } from '../../lab/remote.ts'
import type { Client } from '../../lab/remote.ts'
import { DEVICE_TYPES, MAX_FRAME, parseSnapshot, parseWire } from '../../src/shell/present/wire.ts'

const stroke = (id = 's1') => ({ id, tool: 'pen', color: '#ef2b2d', width: 7, pts: [10, 20, 0.5, 30, 40, 0.8] })
const good = {
  pos: { t: 'pos', deck: 'd', slide: 'one', step: 'a' },
  tool: { t: 'tool', deck: 'd', tool: 'pen', color: 2, black: false },
  ptr: { t: 'ptr', deck: 'd', phase: 'move', x: 100, y: 200, p: 0.7, sid: 's1' },
  ink: { t: 'ink', deck: 'd', msg: { t: 'add', key: 'd/one/a', strokes: [stroke()] } },
}

describe('wire checks', () => {
  it('lets proper messages through, copied', () => {
    for (const m of Object.values(good)) expect(parseWire(m, 'd')).toEqual(m)
    expect(parseWire({ ...good.pos, extra: 'x', from: 'someone' }, 'd')).toEqual(good.pos)
  })
  it('refuses another deck, unknown types, and strange ids', () => {
    expect(parseWire(good.pos, 'other')).toBeNull()
    expect(parseWire({ ...good.pos, t: 'eval' }, 'd')).toBeNull()
    expect(parseWire({ ...good.pos, slide: '../../etc' }, 'd')).toBeNull()
    expect(parseWire({ ...good.pos, step: 'a b' }, 'd')).toBeNull()
    expect(parseWire(null)).toBeNull()
    expect(parseWire([])).toBeNull()
    expect(parseWire('pos')).toBeNull()
  })
  it('refuses numbers that are not numbers or out of the slide', () => {
    expect(parseWire({ ...good.ptr, x: Number.NaN }, 'd')).toBeNull()
    expect(parseWire({ ...good.ptr, x: Infinity }, 'd')).toBeNull()
    expect(parseWire({ ...good.ptr, y: 99999 }, 'd')).toBeNull()
    expect(parseWire({ ...good.ptr, p: 3 }, 'd')).toBeNull()
    expect(parseWire({ ...good.ptr, phase: 'drag' }, 'd')).toBeNull()
    expect(parseWire({ ...good.ptr, x: '5' }, 'd')).toBeNull()
    expect(parseWire({ ...good.tool, color: 9 }, 'd')).toBeNull()
    expect(parseWire({ ...good.tool, color: 1.5 }, 'd')).toBeNull()
    expect(parseWire({ ...good.tool, tool: 'delete' }, 'd')).toBeNull()
    expect(parseWire({ ...good.tool, black: 'yes' }, 'd')).toBeNull()
  })
  it('checks strokes: colour, width, point triples, count', () => {
    const ink = (s: unknown) => ({ ...good.ink, msg: { t: 'add', key: 'd/one/a', strokes: [s] } })
    expect(parseWire(ink({ ...stroke(), color: 'red' }), 'd')).toBeNull()
    expect(parseWire(ink({ ...stroke(), color: 'url(javascript:x)' }), 'd')).toBeNull()
    expect(parseWire(ink({ ...stroke(), width: 9999 }), 'd')).toBeNull()
    expect(parseWire(ink({ ...stroke(), pts: [1, 2] }), 'd')).toBeNull()
    expect(parseWire(ink({ ...stroke(), pts: [] }), 'd')).toBeNull()
    expect(parseWire(ink({ ...stroke(), pts: [1, 2, 3] }), 'd')).toBeNull() // pressure 3
    expect(parseWire(ink({ ...stroke(), pts: new Array(3 * 7000).fill(0.5) }), 'd')).toBeNull()
    expect(parseWire(ink({ ...stroke(), tool: 'laser' }), 'd')).toBeNull()
    expect(parseWire({ ...good.ink, msg: { t: 'add', key: 'bad key', strokes: [stroke()] } }, 'd')).toBeNull()
    expect(parseWire({ ...good.ink, msg: { t: 'add', key: 'd/one/a', strokes: new Array(100).fill(stroke()) } }, 'd')).toBeNull()
    expect(parseWire({ ...good.ink, msg: { t: 'remove', key: 'd/one/a', ids: ['s1'] } }, 'd')).not.toBeNull()
    expect(parseWire({ ...good.ink, msg: { t: 'remove', key: 'd/one/a', ids: [] } }, 'd')).toBeNull()
    expect(parseWire({ ...good.ink, msg: { t: 'wipe', key: 'd/one/a' } }, 'd')).toBeNull()
  })
  it('a device may send step, jump, tool, pointer and ink only', () => {
    expect([...DEVICE_TYPES].sort()).toEqual(['ink', 'pos', 'ptr', 'tool'])
  })
  it('reads a snapshot and refuses a damaged one', () => {
    const snap = { t: 'snapshot', deck: 'd', pos: { slide: 'one', step: 'a' }, tool: { tool: null, color: 0, black: false }, ink: { 'd/one/a': [stroke()] } }
    expect(parseSnapshot(snap, 'd')).toEqual(snap)
    expect(parseSnapshot({ ...snap, pos: { slide: '..', step: 'a' } }, 'd')).toBeNull()
    expect(parseSnapshot({ ...snap, ink: { 'd/one/a': [{ ...stroke(), color: 'x' }] } }, 'd')).toBeNull()
    expect(parseSnapshot({ ...snap, deck: 'x' }, 'd')).toBeNull()
    expect(parseSnapshot({ ...snap, pos: null, tool: null, ink: {} }, 'd')).toMatchObject({ pos: null, tool: null })
  })
})

describe('who may talk to the server', () => {
  it('knows loopback', () => {
    for (const a of ['127.0.0.1', '::1', '::ffff:127.0.0.1', '127.1.2.3']) expect(isLoopback(a)).toBe(true)
    for (const a of ['192.168.1.20', '10.0.0.5', undefined, '::ffff:192.168.1.5']) expect(isLoopback(a)).toBe(false)
  })
  it('allows only its own names and port in the Host header', () => {
    const h = allowedHosts(4000, ['192.168.43.1'])
    expect(h.has('127.0.0.1:4000')).toBe(true)
    expect(h.has('localhost:4000')).toBe(true)
    expect(h.has('192.168.43.1:4000')).toBe(true)
    expect(h.has('evil.example:4000')).toBe(false)
    expect(h.has('127.0.0.1:4001')).toBe(false)
    expect(h.has('localhost')).toBe(false)
  })
  it('an Origin must be the page this server served', () => {
    expect(sameOrigin('http://192.168.43.1:4000', '192.168.43.1:4000')).toBe(true)
    expect(sameOrigin('http://evil.example', '192.168.43.1:4000')).toBe(false)
    expect(sameOrigin(undefined, '192.168.43.1:4000')).toBe(false)
    expect(sameOrigin('http://192.168.43.1:4000', undefined)).toBe(false)
    expect(sameOrigin('null', 'localhost:4000')).toBe(false)
  })
  it('finds the token in a cookie header', () => {
    expect(cookieToken('a=1; lab_token=abc; b=2')).toBe('abc')
    expect(cookieToken(undefined)).toBeUndefined()
    expect(cookieToken('lab_tokenx=abc')).toBeUndefined()
  })
})

describe('pairing', () => {
  const make = () => {
    let t = 1_000_000
    let n = 0
    const p = new Pairing({ now: () => t, code: () => String(100000 + n++) })
    return { p, advance: (ms: number) => (t += ms) }
  }
  it('a right code gives a random token, once, and the next device gets a new code', () => {
    const { p } = make()
    const r = p.try('100000')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.token).toMatch(/^[0-9a-f]{48}$/)
    expect(r.next).toBe('100001')
    expect(p.has(r.token)).toBe(true)
    expect(p.try('100000').ok).toBe(false) // the used code is dead
    expect(p.try('100001').ok).toBe(true)
    const a = new Pairing()
    const b = new Pairing()
    expect(a.code).toMatch(/^\d{6}$/)
    expect(a.code === b.code && a.code === new Pairing().code).toBe(false)
  })
  it('a wrong code is refused with the tries left; five wrong ones lock it for a minute, even for the right code', () => {
    const { p, advance } = make()
    expect(p.try('000000')).toMatchObject({ ok: false, reason: 'wrong', left: 4 })
    expect(p.try('')).toMatchObject({ ok: false, left: 3 })
    expect(p.try(12345)).toMatchObject({ ok: false, left: 2 })
    expect(p.try(null)).toMatchObject({ ok: false, left: 1 })
    expect(p.try('99999')).toMatchObject({ ok: false, reason: 'locked', retryAfter: 60 })
    expect(p.try('100000')).toMatchObject({ ok: false, reason: 'locked' })
    advance(LOCK_MS - 1000)
    expect(p.try('100000')).toMatchObject({ ok: false, reason: 'locked', retryAfter: 1 })
    advance(1500)
    expect(p.try('100000').ok).toBe(true)
  })
  it('a success clears the count of wrong tries', () => {
    const { p } = make()
    for (let i = 0; i < 4; i++) p.try('000000')
    expect(p.try('100000').ok).toBe(true)
    expect(p.try('000000')).toMatchObject({ left: 4 })
  })
  it('tokens that were never given are not accepted', () => {
    const { p } = make()
    expect(p.has('x'.repeat(48))).toBe(false)
    expect(p.has(undefined)).toBe(false)
    expect(p.has('')).toBe(false)
  })
})

describe('the relay', () => {
  function client(role: 'host' | 'remote', id: string) {
    const got: any[] = []
    const c: Client & { got: any[]; closed: number | null; q: number } = {
      id,
      role,
      got,
      closed: null,
      q: 0,
      send: (t) => got.push(JSON.parse(t)),
      queued: () => c.q,
      close: (code) => void (c.closed = code),
    }
    return c
  }
  const text = (m: unknown) => JSON.stringify(m)
  it('tells a new client where the show is, which tool, and all the ink', () => {
    const r = new Relay('d')
    const host = client('host', 'h')
    r.join(host)
    r.message(host, text(good.pos))
    r.message(host, text(good.tool))
    r.message(host, text(good.ink))
    const late = client('remote', 'r1')
    r.join(late)
    expect(late.got[0]).toEqual({ t: 'snapshot', deck: 'd', pos: { slide: 'one', step: 'a' }, tool: { tool: 'pen', color: 2, black: false }, ink: { 'd/one/a': [stroke()] } })
  })
  it('keeps the ink right: a removal takes it out of what late clients get', () => {
    const r = new Relay('d')
    const host = client('host', 'h')
    r.join(host)
    r.message(host, text(good.ink))
    r.message(host, text({ t: 'ink', deck: 'd', msg: { t: 'remove', key: 'd/one/a', ids: ['s1'] } }))
    r.message(host, text(good.ink)) // the same add again (a reconnecting window offers what it has)
    expect(r.snapshot().ink['d/one/a']).toHaveLength(1)
    r.message(host, text({ t: 'ink', deck: 'd', msg: { t: 'remove', key: 'd/one/a', ids: ['s1'] } }))
    expect(r.snapshot().ink['d/one/a']).toHaveLength(0)
  })
  it('a device reaches the laptop and the other devices, not itself; the laptop reaches the devices, not other windows of the laptop', () => {
    const r = new Relay('d')
    const h1 = client('host', 'h1')
    const h2 = client('host', 'h2')
    const t1 = client('remote', 't1')
    const t2 = client('remote', 't2')
    for (const c of [h1, h2, t1, t2]) r.join(c)
    for (const c of [h1, h2, t1, t2]) c.got.length = 0
    expect(r.message(t1, text(good.pos))).toBe('passed')
    expect(h1.got).toHaveLength(1)
    expect(h2.got).toHaveLength(1)
    expect(t2.got).toHaveLength(1)
    expect(t1.got).toHaveLength(0)
    expect(h1.got[0]).toMatchObject({ t: 'pos', slide: 'one', from: 't1' })
    r.message(h1, text(good.ptr))
    expect(t1.got).toHaveLength(1)
    expect(t2.got).toHaveLength(2)
    expect(h2.got).toHaveLength(1) // not again: the browser tells its own windows
  })
  it('drops what does not pass the checks, and never lets a device send hello', () => {
    const r = new Relay('d')
    const t = client('remote', 't')
    const h = client('host', 'h')
    r.join(t)
    r.join(h)
    h.got.length = 0
    expect(r.message(t, 'not json')).toBe('dropped')
    expect(r.message(t, text({ ...good.pos, slide: '../x' }))).toBe('dropped')
    expect(r.message(t, text({ ...good.pos, deck: 'other' }))).toBe('dropped')
    expect(r.message(t, text({ t: 'hello', deck: 'd' }))).toBe('refused')
    expect(h.got).toHaveLength(0)
    expect(r.message(h, text({ t: 'hello', deck: 'd' }))).toBe('passed')
  })
  it('closes a client that sends an enormous message, and limits messages per second', () => {
    let now = 5000
    const r = new Relay('d', () => now)
    const t = client('remote', 't')
    r.join(t)
    expect(r.message(t, 'x'.repeat(MAX_FRAME + 1))).toBe('refused')
    expect(t.closed).toBe(1009)
    const u = client('remote', 'u')
    r.join(u)
    let dropped = 0
    for (let i = 0; i < 3000; i++) if (r.message(u, text(good.ptr)) === 'dropped') dropped++
    expect(dropped).toBeGreaterThan(400)
    now += 1000
    expect(r.message(u, text(good.ptr))).toBe('passed')
  })
  it('a slow device skips pointer moves and is dropped when it is hopeless; the others are not held up', () => {
    const r = new Relay('d')
    const h = client('host', 'h')
    const slow = client('remote', 'slow')
    const fast = client('remote', 'fast')
    for (const c of [h, slow, fast]) r.join(c)
    slow.got.length = 0
    fast.got.length = 0
    slow.q = 2_000_000
    r.message(h, text(good.ptr))
    r.message(h, text(good.pos))
    expect(slow.got.map((m) => m.t)).toEqual(['pos'])
    expect(fast.got.map((m) => m.t)).toEqual(['ptr', 'pos'])
    slow.q = 20_000_000
    r.message(h, text(good.pos))
    expect(slow.closed).toBe(1013)
  })
})

describe('WebSocket frames', () => {
  const masked = (opcode: number, payload: Buffer, fin = true): Buffer => {
    const mask = randomBytes(4)
    const body = Buffer.from(payload)
    for (let i = 0; i < body.length; i++) body[i]! ^= mask[i & 3]!
    const n = body.length
    const head = n < 126 ? Buffer.from([(fin ? 0x80 : 0) | opcode, 0x80 | n]) : Buffer.from([(fin ? 0x80 : 0) | opcode, 0x80 | 126, n >> 8, n & 255])
    return Buffer.concat([head, mask, body])
  }
  it('computes the handshake key as the standard says', () => expect(acceptKey('dGhlIHNhbXBsZSBub25jZQ==')).toBe('s3pPLMBiTxaQ9kYGzzhZRbK+xOo='))
  it('reads masked text frames of every length class, and waits for the rest of a partial one', () => {
    for (const n of [0, 5, 125, 126, 5000, 65535]) {
      const f = parse(masked(0x1, Buffer.alloc(n, 0x61)), 1_000_000)
      expect(f).toMatchObject({ opcode: 1 })
      if (typeof f === 'object') expect(f.payload.length).toBe(n)
    }
    const whole = masked(0x1, Buffer.from('hello'))
    expect(parse(whole.subarray(0, 3), 1000)).toBe('more')
    expect(parse(whole.subarray(0, whole.length - 1), 1000)).toBe('more')
  })
  it('refuses frames that are not masked, fragmented, with extension bits, or too long', () => {
    expect(parse(Buffer.from([0x81, 0x02, 0x61, 0x62]), 1000)).toBe('bad') // not masked
    expect(parse(masked(0x1, Buffer.from('hi'), false), 1000)).toBe('bad') // fragment
    const ext = masked(0x1, Buffer.from('hi'))
    ext[0]! |= 0x40
    expect(parse(ext, 1000)).toBe('bad')
    expect(parse(masked(0x1, Buffer.alloc(2000)), 1000)).toBe('big')
    const huge = Buffer.concat([Buffer.from([0x81, 0xff, 0, 0, 0, 1, 0, 0, 0, 0]), randomBytes(4)])
    expect(parse(huge, 1000)).toBe('big')
  })
  it('writes frames a browser can read', () => {
    const f = frame(0x1, Buffer.from('abc'))
    expect([...f]).toEqual([0x81, 3, 0x61, 0x62, 0x63])
    expect(frame(0x1, Buffer.alloc(300))[1]).toBe(126)
  })
  it('answers a bad handshake with 400', () => {
    let out = ''
    const raw = { end: (s: string) => (out += s), write: () => true, setNoDelay: () => undefined, on: () => undefined } as any
    expect(accept({ headers: {} } as any, raw, 1000)).toBeNull()
    expect(out).toMatch(/400/)
  })
})

describe('the QR picture in the terminal', () => {
  it('is a block of equal-width lines with a light border', async () => {
    const { terminalQr } = await import('../../lab/present-cli.ts')
    const lines = terminalQr('http://192.168.137.1:4173/pair?code=482913').split('\n')
    expect(lines.length).toBeGreaterThan(15)
    expect(new Set(lines.map((l) => l.length)).size).toBe(1)
    expect(lines[0]).toMatch(/^█+$/) // quiet zone: light
    expect(lines.join('')).toMatch(/[▀▄ ]/)
  })
})
