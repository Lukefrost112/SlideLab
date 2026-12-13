import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import type { AddressInfo, Socket as NetSocket } from 'node:net'
import { networkInterfaces } from 'node:os'
import { extname, join, normalize, sep } from 'node:path'
import { accept } from './remote-ws.ts'
import type { Conn } from './remote-ws.ts'
import { allowedHosts, cookieToken, isLoopback, Pairing, Relay, sameOrigin } from './remote.ts'
import type { Client } from './remote.ts'
import { MAX_FRAME } from '../src/shell/present/wire.ts'

// `lab present`: the built deck, a pairing page and a relay, in one small server of its own. It is not the dev server: it holds
// no comments, no source files and no .lab folder, only what `vite build` made. Off unless the command runs.

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.wasm': 'application/wasm', '.map': 'application/json', '.txt': 'text/plain; charset=utf-8',
}

export interface PresentOptions {
  /** The folder `vite build` wrote. */
  dist: string
  deck: string
  /** Listen on the network. Off: only this computer can connect. */
  lan: boolean
  port?: number
  /** Called with the next code each time a device has paired (the terminal shows it). */
  onPaired?: (next: string, paired: number) => void
  log?: (line: string) => void
  /** Tests give their own clock for the lock-out. */
  now?: () => number
  /** For tests: treat the computer's own addresses like any other device (no free pass for loopback), to try the rules of `--lan` without a network. */
  strictLoopback?: boolean
}

export interface PresentServer {
  port: number
  /** Addresses a device can use (empty unless `lan`). */
  lanAddresses: string[]
  pairing: Pairing
  relay: Relay
  /** Cut every connection and refuse new ones for `ms`: what a bad network does. For tests and for trying the "reconnecting" screens. */
  interrupt(ms: number): void
  stop(): Promise<void>
}

export function lanIPv4(): string[] {
  const out: string[] = []
  for (const list of Object.values(networkInterfaces())) for (const i of list ?? []) if (i.family === 'IPv4' && !i.internal) out.push(i.address)
  return out
}

/** The path of a request, decoded, or null when it is not a proper one ("//", "/%zz"): such a request must not stop the server. */
function pathOf(req: IncomingMessage): string | null {
  try {
    return decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)
  } catch {
    return null
  }
}

const MAX_CONNECTIONS = 64 // a laptop, a tablet and a phone need five; the rest of the room needs none

const PAIR_PAGE = (deck: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Connect this device</title><meta name="robots" content="noindex"><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0c0e13;color:#eef1f6;font:18px/1.45 system-ui,sans-serif}
main{width:min(420px,calc(100vw - 32px))}h1{font-size:24px;margin:0 0 8px}p{margin:0 0 16px;color:#a4adbd}
input{width:100%;box-sizing:border-box;height:64px;font:600 32px ui-monospace,monospace;letter-spacing:.3em;text-align:center;border-radius:12px;border:1px solid #3a4152;background:#151922;color:#fff}
input:focus{outline:2px solid #ff2d95}button{margin-top:12px;width:100%;height:56px;border:0;border-radius:12px;background:#ff2d95;color:#fff;font:600 20px system-ui}
#msg{min-height:1.5em;margin-top:12px;color:#ffb4a8}</style></head><body><main>
<h1>Connect this device</h1><p>Type the 6 digits shown on the laptop, or scan the picture there.</p>
<input id="code" inputmode="numeric" autocomplete="off" maxlength="6" aria-label="Pairing code" autofocus>
<button id="go" type="button">Connect</button><div id="msg" role="status"></div></main>
<script>
const deck=${JSON.stringify(deck)};const input=document.getElementById('code'),msg=document.getElementById('msg');let busy=false
async function go(){if(busy||!/^\\d{6}$/.test(input.value))return;busy=true;msg.textContent='Connecting...'
try{const r=await fetch('/api/pair',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:input.value})});const j=await r.json()
if(j.ok){msg.style.color='#a8f0c8';msg.textContent='Connected.';location.replace('/?remote#/'+encodeURIComponent(deck));return}
msg.textContent=j.reason==='locked'?'Too many wrong codes. Wait '+j.retryAfter+' seconds and try again.':'That code is not right. '+j.left+' tries left.'
}catch(e){msg.textContent='Cannot reach the laptop. Is this device on the same network?'}busy=false}
document.getElementById('go').onclick=go;input.oninput=()=>{input.value=input.value.replace(/\\D/g,'');if(input.value.length===6)go()}
const c=new URLSearchParams(location.search).get('code');if(c){input.value=c.replace(/\\D/g,'').slice(0,6);go()}
</script></body></html>`

function json(res: ServerResponse, status: number, body: unknown, extra: Record<string, string> = {}): void {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra })
  res.end(JSON.stringify(body))
}

export async function startPresentServer(o: PresentOptions): Promise<PresentServer> {
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(o.deck)) throw new Error(`Deck name "${o.deck}" has characters the relay does not accept (letters, digits, . _ -).`)
  const log = o.log ?? (() => undefined)
  const pairing = new Pairing({ now: o.now })
  const relay = new Relay(o.deck, o.now)
  let nextId = 1
  const lan = o.lan ? lanIPv4() : []
  let hosts: Set<string> = new Set()
  const dist = o.dist
  const index = readFileSync(join(dist, 'index.html'), 'utf8').replace('</head>', `<script>window.__SLIDELAB_RELAY=${JSON.stringify(o.deck)}</script></head>`)

  const hostOk = (req: IncomingMessage) => hosts.has(req.headers.host ?? '')
  const addr = (req: IncomingMessage) => req.socket.remoteAddress
  const local = (req: IncomingMessage) => !o.strictLoopback && isLoopback(addr(req))
  const authorized = (req: IncomingMessage) => local(req) || pairing.has(cookieToken(req.headers.cookie))
  const conns = new Set<Conn>()
  let heldUntil = 0

  const server: Server = createServer((req, res) => {
    const common = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }
    if (!hostOk(req)) {
      res.writeHead(421, common)
      return void res.end('Unknown host name')
    }
    const path = pathOf(req)
    if (path === null || path.includes('\0')) {
      res.writeHead(400, common)
      return void res.end('Bad address')
    }
    if (req.method === 'POST' && path === '/api/pair') {
      if (!sameOrigin(req.headers.origin, req.headers.host) || !/^application\/json/.test(req.headers['content-type'] ?? '')) return json(res, 403, { ok: false, reason: 'refused' })
      let body = ''
      req.on('error', () => undefined)
      req.on('data', (d: Buffer) => {
        body += d
        if (body.length > 400) req.destroy()
      })
      req.on('end', () => {
        let code: unknown
        try {
          code = (JSON.parse(body) as { code?: unknown }).code
        } catch {
          return json(res, 400, { ok: false, reason: 'bad' })
        }
        const r = pairing.try(code)
        if (r.ok) {
          log(`paired a device (${pairing.paired} so far)`)
          o.onPaired?.(r.next, pairing.paired)
          return json(res, 200, { ok: true }, { 'set-cookie': `lab_token=${r.token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000` })
        }
        log(r.reason === 'locked' ? `pairing locked for ${r.retryAfter} s` : `a wrong code (${r.left} tries left)`)
        json(res, r.reason === 'locked' ? 429 : 403, { ok: false, reason: r.reason, retryAfter: r.retryAfter, left: r.left })
      })
      return
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, common)
      return void res.end()
    }
    if (path === '/pair') {
      res.writeHead(200, { ...common, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'" })
      return void res.end(PAIR_PAGE(o.deck))
    }
    if (!authorized(req)) {
      // A device that has not paired gets the pairing page and nothing else.
      res.writeHead(303, { ...common, location: '/pair' })
      return void res.end()
    }
    // static files of the built copy
    let rel = path
    if (rel === '/' || rel === '/index.html') {
      res.writeHead(200, { ...common, 'content-type': TYPES['.html']!, 'cache-control': 'no-store' })
      return void res.end(req.method === 'HEAD' ? undefined : index)
    }
    rel = normalize(rel).replace(/^[/\\]+/, '')
    const file = join(dist, rel)
    if (!file.startsWith(dist + sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, common)
      return void res.end('Not found')
    }
    res.writeHead(200, { ...common, 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-cache' })
    res.end(req.method === 'HEAD' ? undefined : readFileSync(file))
  })

  server.on('upgrade', (req: IncomingMessage, socket: NetSocket) => {
    socket.on('error', () => socket.destroy()) // a device that vanishes in the middle must not stop the server
    const refuse = (code: number, why: string) => {
      socket.end(`HTTP/1.1 ${code} ${why}\r\nConnection: close\r\n\r\n`)
    }
    if (pathOf(req) !== '/relay') return refuse(404, 'Not Found')
    if (!hostOk(req) || !sameOrigin(req.headers.origin, req.headers.host)) return refuse(403, 'Forbidden')
    if (!authorized(req) && !o.lan && !o.strictLoopback) return refuse(403, 'Forbidden')
    if (Date.now() < heldUntil) return refuse(503, 'Service Unavailable')
    const loopback = local(req)
    if (!loopback && conns.size >= MAX_CONNECTIONS) return refuse(503, 'Service Unavailable')
    const cookie = cookieToken(req.headers.cookie)
    const conn: Conn | null = accept(req, socket, MAX_FRAME)
    if (!conn) return
    conns.add(conn)
    let client: Client | null = null
    const timer = setTimeout(() => conn.close(4408, 'no hello'), 5000)
    conn.onMessage = (text) => {
      if (client) {
        relay.message(client, text)
        return
      }
      // The first message says who is there: the laptop's own window, or a paired device.
      clearTimeout(timer)
      let m: { t?: unknown; role?: unknown; token?: unknown } = {}
      try {
        m = JSON.parse(text) as typeof m
      } catch {
        return conn.close(4400, 'bad hello')
      }
      if (m.t !== 'auth') return conn.close(4400, 'bad hello')
      let role: 'host' | 'remote'
      if (m.role === 'host') {
        if (!loopback) return conn.close(4403, 'only the laptop itself can be the show')
        role = 'host'
      } else if (m.role === 'remote') {
        if (!pairing.has(typeof m.token === 'string' ? m.token : cookie)) return conn.close(4401, 'not paired')
        role = 'remote'
      } else return conn.close(4400, 'bad hello')
      client = { id: `r${nextId++}${randomBytes(3).toString('hex')}`, role, send: (t) => conn.send(t), queued: () => conn.queued, close: (c, r) => conn.close(c, r) }
      relay.join(client)
      log(`${role === 'host' ? 'a window of the laptop' : 'a device'} joined (${relay.size} connected)`)
    }
    conn.onClose = () => {
      conns.delete(conn)
      clearTimeout(timer)
      if (client) {
        relay.leave(client.id)
        log(`${client.role === 'host' ? 'a window' : 'a device'} left (${relay.size} connected)`)
      }
    }
  })

  await new Promise<void>((ok, fail) => {
    server.once('error', fail)
    server.listen(o.port ?? 0, o.lan ? '0.0.0.0' : '127.0.0.1', () => ok())
  })
  const port = (server.address() as AddressInfo).port
  hosts = allowedHosts(port, lan)
  return {
    port,
    lanAddresses: lan,
    pairing,
    relay,
    interrupt(ms) {
      heldUntil = Date.now() + ms
      for (const c of [...conns]) c.close(1012, 'interrupted')
    },
    stop: () =>
      new Promise<void>((ok) => {
        server.closeAllConnections()
        server.close(() => ok())
      }),
  }
}
