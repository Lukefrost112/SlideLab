import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, relative, sep } from 'node:path'
import { gzipSync } from 'node:zlib'
import { slideIdFromFile } from '../src/core/paths.ts'
import { isCommentId, parseNewComment, parseSrc } from '../src/shell/comment-types.ts'
import type { DesignComment, NewComment } from '../src/shell/comment-types.ts'
import { sameOrigin } from './comments-api.ts'
import { addReply, createComment, listComments } from './comments.ts'
import type { DeckEntry } from './roots.ts'

// `lab review`: one deck, for one person somewhere else, behind a password. Made to stand behind a public tunnel, so:
//  - It holds a finished build in memory and answers only with that. No address ever becomes a file path.
//  - Nobody is trusted for where they connect from: a tunnel's visitors all arrive from 127.0.0.1.
//  - The deck is fixed when the server starts. The only writes are: a comment, a reply, done, reopen.

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.wasm': 'application/wasm',
}
const PACKED = new Set(['.html', '.js', '.css', '.json', '.svg', '.gltf', '.wasm', '.ttf'])

export const LIMITS = { body: 32 * 1024, text: 4000, comments: 500, replies: 200, writesPerMinute: 20, tries: 5, lockMs: 60_000, lockMaxMs: 3_600_000, sessionMs: 12 * 3_600_000, sessions: 50 }

interface Asset { type: string; plain: Buffer; gzip?: Buffer }
/** A build, read into memory. */
export interface Copy { id: string; files: Map<string, Asset> }

export function readCopy(dir: string, id: string): Copy {
  const files = new Map<string, Asset>()
  for (const e of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue
    const abs = join(e.parentPath, e.name)
    const ext = extname(e.name).toLowerCase()
    const type = TYPES[ext]
    if (!type) continue // a kind of file the deck cannot need (a source map, for one)
    let plain = readFileSync(abs)
    const at = `/${relative(dir, abs).split(sep).join('/')}`
    if (at === '/index.html') plain = Buffer.from(plain.toString('utf8').replace('</head>', `<meta name="lab-build" content="${id}"><meta name="robots" content="noindex"></head>`))
    files.set(at, { type, plain, gzip: PACKED.has(ext) ? gzipSync(plain) : undefined })
  }
  if (!files.has('/index.html')) throw new Error('The build has no index.html')
  return { id, files }
}

export interface ReviewOptions {
  /** The deck as reviewers may see it: without the slides that read a private file. */
  deck: () => DeckEntry
  deckName: string
  /** How the deck's files are named in comments: "<root folder>/<deck>". */
  shownDir: string
  password: string
  copy: Copy
  port?: number
  now?: () => number
  log?: (line: string) => void
}

export interface ReviewServer {
  port: number
  /** Show a newer build. The one before stays readable for pages that are still open on it. */
  show(copy: Copy): void
  /** Also answer under this host name (the tunnel's). */
  allowHost(host: string): void
  stop(): Promise<void>
}

const sha = (s: string) => createHash('sha256').update(s).digest()
const COOKIE = '__Host-lab_review'

/** Words from outside end up in a terminal and in an agent's input: no control characters. */
// eslint-disable-next-line no-control-regex
const tidy = (s: string) => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, '')

const loginPage = (note: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Slides</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0c0e11;color:#eef0ec;font:18px/1.45 system-ui,sans-serif}
form{width:min(380px,calc(100vw - 32px));display:grid;gap:14px}label{font-weight:600}
input[type=password]{box-sizing:border-box;width:100%;height:52px;margin-top:6px;padding:0 14px;font:18px ui-monospace,monospace;border:1px solid #4a525a;border-radius:8px;background:#171a1e;color:#fff}
input:focus-visible,button:focus-visible{outline:2px solid #ff7a4a;outline-offset:2px}.low{font-weight:400;display:flex;gap:10px;align-items:center;color:#b6bdc3}
button{height:52px;border:0;border-radius:8px;background:#ff7a4a;color:#0c0e11;font:700 18px system-ui}p{margin:0;color:#ffb4a0}</style></head><body>
<form method="post" action="/login"><label>Password<input type="password" name="password" autocomplete="current-password" required autofocus></label>
<label class="low"><input type="checkbox" name="low" value="1"> Slow laptop: simpler 3D</label><button>Open the slides</button>${note ? `<p role="alert">${note}</p>` : ''}</form></body></html>`

const COMMON = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'x-robots-tag': 'noindex, nofollow',
  'cross-origin-resource-policy': 'same-origin',
  'cross-origin-opener-policy': 'same-origin',
}
const LOGIN_CSP = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
// Scripts only from this server. Styles may be inline: React and the maths renderer write them.
const DECK_CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; frame-src 'self'; frame-ancestors 'self'; form-action 'self'; base-uri 'none'"

class Refused extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((ok, fail) => {
    const parts: Buffer[] = []
    let size = 0
    req.on('error', fail)
    req.on('data', (d: Buffer) => {
      size += d.length
      if (size > LIMITS.body) {
        req.removeAllListeners('data')
        req.resume()
        return fail(new Refused(413, 'That is too long.'))
      }
      parts.push(d)
    })
    req.on('end', () => ok(Buffer.concat(parts).toString('utf8')))
  })
}

/** What a reviewer is told about a comment: no line of source, no pictures. */
function outward(c: DesignComment): DesignComment {
  const { screenshot: _s, screenshotError: _e, ...rest } = c
  const { line: _l, ...target } = c.target
  return { ...rest, target }
}

export async function startReviewServer(o: ReviewOptions): Promise<ReviewServer> {
  if (o.password.length < 20) throw new Error('The review password is too short.')
  const log = o.log ?? (() => undefined)
  const now = o.now ?? Date.now
  const secret = sha(o.password)
  const sessions = new Map<string, { until: number; writes: number[] }>() // key: hash of the cookie
  const wrong = new Map<string, { n: number; until: number }>()
  const hosts = new Set<string>()
  let copy = o.copy
  let older: Copy | null = null

  const plain = (res: ServerResponse, status: number, text: string, extra: Record<string, string> = {}) => {
    res.writeHead(status, { ...COMMON, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'", ...extra })
    res.end(text)
  }
  const json = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { ...COMMON, 'content-type': 'application/json', 'cache-control': 'no-store' })
    res.end(JSON.stringify(body))
  }
  const login = (res: ServerResponse, status: number, note = '') => {
    res.writeHead(status, { ...COMMON, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': LOGIN_CSP })
    res.end(loginPage(note))
  }

  const session = (req: IncomingMessage) => {
    const token = (req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
    if (!token || token.length > 100) return null
    const key = sha(token).toString('hex')
    const s = sessions.get(key)
    if (!s) return null
    if (s.until < now()) {
      sessions.delete(key)
      return null
    }
    return s
  }

  async function tryLogin(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!sameOrigin(req)) return plain(res, 403, 'Refused')
    // Behind Cloudflare this header is the visitor's address and cannot be set by the visitor. It only decides who has to wait, never who gets in.
    const who = String(req.headers['cf-connecting-ip'] ?? 'local').slice(0, 64)
    const form = new URLSearchParams(await readBody(req))
    const w = wrong.get(who)
    if (w && w.until > now()) return login(res, 429, `Too many wrong tries. Wait ${Math.ceil((w.until - now()) / 1000)} seconds.`)
    if (!timingSafeEqual(sha((form.get('password') ?? '').trim()), secret)) {
      const n = (w?.n ?? 0) + 1
      if (wrong.size > 5000) wrong.delete(wrong.keys().next().value!)
      const over = n - LIMITS.tries
      wrong.set(who, { n, until: over >= 0 ? now() + Math.min(LIMITS.lockMaxMs, LIMITS.lockMs * 2 ** over) : 0 })
      log(`a wrong password (${n} from this visitor)`)
      return login(res, 401, 'That password is not right.')
    }
    wrong.delete(who)
    const token = randomBytes(32).toString('base64url')
    if (sessions.size >= LIMITS.sessions) sessions.delete(sessions.keys().next().value!)
    sessions.set(sha(token).toString('hex'), { until: now() + LIMITS.sessionMs, writes: [] })
    log('somebody signed in')
    const first = o.deck().slides[0]
    res.writeHead(303, {
      ...COMMON, 'cache-control': 'no-store',
      'set-cookie': `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${LIMITS.sessionMs / 1000}`,
      location: `/${form.get('low') ? '?quality=low' : ''}#/${o.deckName}${first ? `/${slideIdFromFile(first)}` : ''}`,
    })
    res.end()
  }

  /** Only lines of this deck's own code, or of SlideLab's. The comment tools send them, but anybody signed in could send anything. */
  const okSrc = (src: string) => {
    const file = parseSrc(src)?.file
    return !!file && /^[\w./-]+\.tsx$/.test(file) && !file.includes('..') && (file.startsWith(`${o.shownDir}/`) || file.startsWith('src/'))
  }

  function checked(raw: unknown, deck: DeckEntry): NewComment {
    const r = parseNewComment(raw)
    if (!r.ok) throw new Refused(400, r.error)
    const v = r.value
    const file = deck.slides.find((f) => slideIdFromFile(f) === v.slide)
    if (v.deck !== o.deckName || !file) throw new Refused(404, 'No such slide')
    if (v.text.length > LIMITS.text) throw new Refused(413, `A comment can have ${LIMITS.text} characters.`)
    const t = v.target
    const own = t.own && okSrc(t.own) ? t.own : undefined
    const src = okSrc(t.src) ? t.src : `${o.shownDir}/slides/${file.split(sep).pop()}:1:1`
    const via = t.via.filter((x) => /^[\w$.]*@/.test(x) && okSrc(x.slice(x.indexOf('@') + 1)))
    const near = (n: number) => Math.min(4000, Math.max(-4000, n))
    return {
      deck: o.deckName, slide: v.slide, step: tidy(v.step), text: tidy(v.text), author: tidy(v.author).replace(/\s+/g, ' '),
      point: { x: near(v.point.x), y: near(v.point.y) },
      target: { ...t, src, own, via, label: tidy(t.label), text: t.text && tidy(t.text), part: t.part && tidy(t.part), box: { x: near(t.box.x), y: near(t.box.y), w: near(t.box.w), h: near(t.box.h) } },
    }
  }

  async function comments(req: IncomingMessage, res: ServerResponse, path: string, query: URLSearchParams, who: { writes: number[] }): Promise<void> {
    const deck = o.deck()
    const onShow = new Set(deck.slides.map(slideIdFromFile))
    const visible = () => listComments(deck).comments.filter((c) => onShow.has(c.slide))
    const rest = path.slice('/__lab/api/comments'.length)
    if (req.method !== 'POST') {
      if (rest !== '' || query.get('deck') !== o.deckName) throw new Refused(404, 'Not found')
      return json(res, 200, { comments: visible().map(outward), broken: [], build: copy.id })
    }
    if (!sameOrigin(req)) throw new Refused(403, 'Refused')
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new Refused(415, 'Send JSON')
    const raw = await readBody(req)
    const t = now()
    who.writes = who.writes.filter((x) => x > t - 60_000)
    if (who.writes.length >= LIMITS.writesPerMinute) throw new Refused(429, 'That is a lot at once. Wait a minute and try again')
    who.writes.push(t)
    let body: Record<string, unknown>
    try {
      body = JSON.parse(raw) as Record<string, unknown>
    } catch {
      throw new Refused(400, 'Not valid JSON')
    }
    if (typeof body !== 'object' || body === null) throw new Refused(400, 'Not valid JSON')

    if (rest === '') {
      const input = checked(body, deck)
      if (!input.text.trim() || !input.author.trim()) throw new Refused(400, 'A comment needs text and a name')
      if (visible().length >= LIMITS.comments) throw new Refused(409, 'This deck has all the comments it can hold')
      const c = createComment(deck, input, new Date(), 'review')
      log(`comment ${c.id} on ${c.slide}`)
      return json(res, 201, { comment: outward(c), build: copy.id })
    }
    const m = /^\/([^/]+)\/([^/]+)\/reply$/.exec(rest)
    if (!m || m[1] !== encodeURIComponent(o.deckName) || !isCommentId(m[2])) throw new Refused(404, 'Not found')
    const c = visible().find((x) => x.id === m[2])
    if (!c) throw new Refused(404, 'No such comment')
    const kind = body.status === undefined ? 'reply' : body.status === 'done' ? 'done' : body.status === 'open' ? 'reopen' : null
    const text = tidy(typeof body.text === 'string' ? body.text : '').trim()
    const author = tidy(typeof body.author === 'string' ? body.author : '').replace(/\s+/g, ' ').trim()
    if (!kind) throw new Refused(400, 'A reply can only mark a comment done or open')
    if (!author || author.length > 60 || (kind === 'reply' && !text)) throw new Refused(400, 'A reply needs text and a name')
    if (text.length > LIMITS.text) throw new Refused(413, `A reply can have ${LIMITS.text} characters.`)
    if (c.replies.length >= LIMITS.replies) throw new Refused(409, 'This comment has all the replies it can hold')
    const changed = await addReply(deck, c.id, { author, text, kind, from: 'review' })
    log(`${kind} on ${c.id}`)
    json(res, 200, { comment: outward(changed), build: copy.id })
  }

  async function answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!hosts.has((req.headers.host ?? '').toLowerCase())) return plain(res, 421, 'Unknown host name')
    let url: URL
    let path: string
    try {
      url = new URL(req.url ?? '/', 'http://x')
      path = decodeURIComponent(url.pathname)
    } catch {
      return plain(res, 400, 'Bad address')
    }
    if (path === '/login' && req.method === 'POST') return tryLogin(req, res)
    const who = session(req)
    if (!who) {
      // Without the password there is one page, whatever was asked for, and it says nothing about the deck.
      if (req.method === 'GET' && (path === '/' || path === '/login' || /\btext\/html\b/.test(req.headers.accept ?? ''))) return login(res, 401)
      return plain(res, 401, 'Password needed')
    }
    if (path === '/__lab/api/comments' || path.startsWith('/__lab/api/comments/')) return comments(req, res, url.pathname, url.searchParams, who)
    if (req.method !== 'GET' && req.method !== 'HEAD') return plain(res, 405, 'Not allowed', { allow: 'GET, HEAD' })
    if (path === '/' || path === '/login') path = '/index.html'
    const file = path === '/index.html' ? copy.files.get(path) : (copy.files.get(path) ?? older?.files.get(path))
    if (!file) return plain(res, 404, 'Not found')
    const zip = file.gzip && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))
    const body = zip ? file.gzip! : file.plain
    res.writeHead(200, {
      ...COMMON,
      'content-type': file.type,
      'content-length': String(body.length),
      'content-security-policy': DECK_CSP,
      // "private": the tunnel's own cache must not keep a copy that it would hand out without the password.
      'cache-control': path === '/index.html' ? 'no-store' : 'private, max-age=86400, immutable',
      'cdn-cache-control': 'no-store',
      vary: 'accept-encoding, cookie',
      ...(zip ? { 'content-encoding': 'gzip' } : {}),
    })
    res.end(req.method === 'HEAD' ? undefined : body)
  }

  const server: Server = createServer({ maxHeaderSize: 16 * 1024, headersTimeout: 10_000, requestTimeout: 20_000 }, (req, res) => {
    answer(req, res).catch((e: unknown) => {
      if (res.headersSent) return void res.destroy()
      if (e instanceof Refused) return json(res, e.status, { error: e.message })
      log(`error: ${e instanceof Error ? e.message : String(e)}`)
      json(res, 500, { error: 'Something went wrong here. Try again' }) // the reason stays on this side: it can name files
    })
  })
  server.maxConnections = 100
  server.on('upgrade', (_req, socket) => socket.destroy()) // there is no WebSocket here
  server.on('clientError', (_e, socket) => socket.destroy())

  await new Promise<void>((ok, fail) => {
    server.once('error', fail)
    server.listen(o.port ?? 0, '127.0.0.1', () => ok())
  })
  const port = (server.address() as AddressInfo).port
  hosts.add(`127.0.0.1:${port}`).add(`localhost:${port}`)
  return {
    port,
    show(next) {
      older = copy
      copy = next
    },
    allowHost: (h) => void hosts.add(h.toLowerCase()),
    stop: () =>
      new Promise<void>((ok) => {
        server.closeAllConnections()
        server.close(() => ok())
      }),
  }
}
