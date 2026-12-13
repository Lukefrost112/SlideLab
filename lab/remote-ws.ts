import { createHash } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import type { Socket as NetSocket } from 'node:net'

// A small WebSocket server (RFC 6455), because a dependency is one more thing that has to be trusted on a network.
// Text messages only. Messages must come in one unfragmented frame, masked as browsers do, and not longer than `maxBytes`.

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

export const acceptKey = (key: string): string => createHash('sha1').update(key + GUID).digest('base64')

export interface Conn {
  send(text: string): void
  close(code?: number, reason?: string): void
  /** Bytes waiting to be written: a slow device must not make the show wait. */
  readonly queued: number
  onMessage: (text: string) => void
  onClose: () => void
  closed: boolean
}

/** Take over an HTTP upgrade request. Returns null (after answering) if it is not a proper WebSocket handshake. */
export function accept(req: IncomingMessage, raw: NetSocket, maxBytes: number): Conn | null {
  const key = req.headers['sec-websocket-key']
  if (req.headers.upgrade?.toLowerCase() !== 'websocket' || typeof key !== 'string' || req.headers['sec-websocket-version'] !== '13') {
    raw.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n')
    return null
  }
  raw.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${acceptKey(key)}\r\n\r\n`)
  raw.setNoDelay(true)
  const sock: Conn = {
    closed: false,
    onMessage: () => undefined,
    onClose: () => undefined,
    get queued() {
      return raw.writableLength
    },
    send(text) {
      if (!sock.closed) raw.write(frame(0x1, Buffer.from(text, 'utf8')))
    },
    close(code = 1000, reason = '') {
      if (sock.closed) return
      const body = Buffer.alloc(2 + Buffer.byteLength(reason))
      body.writeUInt16BE(code, 0)
      body.write(reason, 2)
      raw.end(frame(0x8, body))
      setTimeout(() => raw.destroy(), 500).unref() // a client that does not hang up is cut off
      finish()
    },
  }
  const finish = () => {
    if (sock.closed) return
    sock.closed = true
    sock.onClose()
  }
  let buf: Buffer = Buffer.alloc(0)
  raw.on('data', (chunk: Buffer) => {
    if (sock.closed) return // refused: whatever still comes is not kept
    buf = Buffer.concat([buf, chunk])
    for (;;) {
      const f = parse(buf, maxBytes)
      if (f === 'more') return
      if (f === 'bad') return sock.close(1002, 'protocol error')
      if (f === 'big') return sock.close(1009, 'message too big')
      buf = buf.subarray(f.used)
      if (f.opcode === 0x8) return sock.close(1000)
      if (f.opcode === 0x9) raw.write(frame(0xa, f.payload)) // ping: answer with the same bytes
      else if (f.opcode === 0x1) sock.onMessage(f.payload.toString('utf8'))
      else if (f.opcode !== 0xa) return sock.close(1003, 'text only')
      if (sock.closed) return
    }
  })
  raw.on('close', finish)
  raw.on('error', finish)
  return sock
}

export function frame(opcode: number, payload: Buffer): Buffer {
  const n = payload.length
  const head = n < 126 ? Buffer.from([0x80 | opcode, n]) : n < 65536 ? Buffer.from([0x80 | opcode, 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([0x80 | opcode, 127, 0, 0, 0, 0]), Buffer.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])])
  return Buffer.concat([head, payload])
}

export type Parsed = { opcode: number; payload: Buffer; used: number } | 'more' | 'bad' | 'big'

/** One client frame from the start of `buf`. */
export function parse(buf: Buffer, maxBytes: number): Parsed {
  if (buf.length < 2) return 'more'
  const fin = (buf[0]! & 0x80) !== 0
  const opcode = buf[0]! & 0x0f
  if ((buf[0]! & 0x70) !== 0 || !fin) return 'bad' // extensions and fragments are not used
  if ((buf[1]! & 0x80) === 0) return 'bad' // clients must mask
  let len = buf[1]! & 0x7f
  let at = 2
  if (len === 126) {
    if (buf.length < 4) return 'more'
    len = buf.readUInt16BE(2)
    at = 4
  } else if (len === 127) {
    if (buf.length < 10) return 'more'
    if (buf.readUInt32BE(2) !== 0) return 'big'
    len = buf.readUInt32BE(6)
    at = 10
  }
  if (opcode >= 0x8 && len > 125) return 'bad' // control frames are short
  if (len > maxBytes) return 'big'
  if (buf.length < at + 4 + len) return 'more'
  const mask = buf.subarray(at, at + 4)
  const payload = Buffer.from(buf.subarray(at + 4, at + 4 + len))
  for (let i = 0; i < len; i++) payload[i]! ^= mask[i & 3]!
  return { opcode, payload, used: at + 4 + len }
}
