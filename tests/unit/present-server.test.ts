import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startPresentServer } from '../../lab/present-server.ts'
import type { PresentServer } from '../../lab/present-server.ts'

// What somebody on the same network, without the pairing code, can try. The server must refuse and stay up. Loopback only.

let server: PresentServer
let dist: string
beforeAll(async () => {
  dist = mkdtempSync(join(tmpdir(), 'slidelab-ps-'))
  writeFileSync(join(dist, 'index.html'), '<head></head>the deck')
  server = await startPresentServer({ dist, deck: 'x', lan: false, strictLoopback: true })
})
afterAll(async () => {
  await server.stop()
  rmSync(dist, { recursive: true, force: true })
})

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Send raw bytes, give back the first line of the answer. */
const raw = (text: string) =>
  new Promise<string>((ok) => {
    let out = ''
    const c = connect(server.port, '127.0.0.1', () => c.write(text))
    c.on('data', (d) => {
      out += d
      c.destroy()
    })
    c.on('error', () => undefined)
    c.on('close', () => ok(out.split('\r\n')[0]!))
  })
const host = () => `Host: 127.0.0.1:${server.port}\r\n`
const upgrade = () => `${host()}Origin: http://127.0.0.1:${server.port}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`

describe('a device that has not paired', () => {
  it('gets the pairing page and nothing else', async () => {
    for (const p of ['/', '/index.html', '/assets/a.js', '/../package.json', '/%2e%2e/package.json']) expect(await raw(`GET ${p} HTTP/1.1\r\n${host()}Connection: close\r\n\r\n`)).toContain('303')
    expect(await raw(`GET / HTTP/1.1\r\nHost: evil.example\r\nConnection: close\r\n\r\n`)).toContain('421')
  })

  it('cannot stop the server with a broken address', async () => {
    expect(await raw(`GET // HTTP/1.1\r\n${host()}Connection: close\r\n\r\n`)).toContain('400')
    expect(await raw(`GET /%zz HTTP/1.1\r\n${host()}Connection: close\r\n\r\n`)).toContain('400')
    expect(await raw(`GET // HTTP/1.1\r\n${upgrade()}`)).toContain('404')
    expect(await raw(`GET /pair HTTP/1.1\r\n${host()}Connection: close\r\n\r\n`)).toContain('200')
  })

  it('is cut off when it keeps sending after a refusal', async () => {
    const c = connect(server.port, '127.0.0.1')
    c.on('error', () => undefined)
    c.resume()
    c.write(`GET /relay HTTP/1.1\r\n${upgrade()}`)
    await sleep(100)
    c.write(Buffer.from([0x81, 0xff, 0, 0, 0, 1, 0, 0, 0, 0])) // announces 4 GB
    for (let i = 0; i < 100 && !c.destroyed; i++) {
      c.write(Buffer.alloc(65536))
      await sleep(20)
    }
    expect(c.destroyed).toBe(true)
  })

  it('cannot use up the connections: the 65th is refused', async () => {
    const open = Array.from({ length: 64 }, () => {
      const c = connect(server.port, '127.0.0.1')
      c.on('error', () => undefined)
      c.write(`GET /relay HTTP/1.1\r\n${upgrade()}`)
      return c
    })
    await sleep(300)
    expect(await raw(`GET /relay HTTP/1.1\r\n${upgrade()}`)).toContain('503')
    for (const c of open) c.destroy()
  })
})
