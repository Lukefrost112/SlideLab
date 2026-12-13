import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { absoluteFile, findDeckEntry, listComments } from '../../lab/comments.ts'
import { pagesOf } from '../../lab/export.ts'
import { LIMITS, readCopy, startReviewServer } from '../../lab/review-server.ts'
import type { ReviewServer } from '../../lab/review-server.ts'
import { slideVersions, withoutPrivateSlides } from '../../lab/vite-plugin.ts'
import type { SlideListing } from '../../src/core/types.ts'

// What a stranger who finds the link, and a visitor with the password, can try.

const PASSWORD = 'a-long-password-for-tests-only'
const was = process.env.SLIDELAB_DECKS
let tmp: string
let server: ReviewServer
let clock = 1_000_000
let cookie = ''

interface Answer { status: number; headers: Record<string, string | string[] | undefined>; body: string }
const send = (method: string, path: string, headers: Record<string, string> = {}, body?: string) =>
  new Promise<Answer>((ok, fail) => {
    const q = request({ host: '127.0.0.1', port: server.port, method, path, headers: { host: `127.0.0.1:${server.port}`, ...headers } }, (res) => {
      let text = ''
      res.on('data', (d) => (text += d))
      res.on('end', () => ok({ status: res.statusCode!, headers: res.headers, body: text }))
    })
    q.on('error', fail)
    q.end(body)
  })
const origin = () => `http://127.0.0.1:${server.port}`
const login = (password: string, extra: Record<string, string> = {}) =>
  send('POST', '/login', { origin: origin(), 'content-type': 'application/x-www-form-urlencoded', ...extra }, new URLSearchParams({ password }).toString())
const post = (body: unknown, path = '/__lab/api/comments', extra: Record<string, string> = {}) =>
  send('POST', path, { origin: origin(), cookie, 'content-type': 'application/json', ...extra }, JSON.stringify(body))
const comment = (over: object = {}) => ({
  deck: 'rdeck', slide: 'intro', step: 'main', text: 'Bigger', author: 'Ana', point: { x: 1, y: 1 },
  target: { src: 'ext/rdeck/slides/010-intro.tsx:1:1', via: [], box: { x: 0, y: 0, w: 9, h: 9 }, label: 'h1' }, ...over,
})

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'slidelab-review-test-'))
  const deck = join(tmp, 'ext/rdeck')
  mkdirSync(join(deck, 'slides'), { recursive: true })
  writeFileSync(join(deck, 'deck.ts'), 'export default {}\n')
  writeFileSync(join(deck, 'team.private.json'), '{"people":["SECRET NAME"]}\n')
  writeFileSync(join(deck, 'slides/010-intro.tsx'), '<h1 />\n')
  writeFileSync(join(deck, 'slides/020-names.tsx'), "import.meta.glob('../team.private.json')\n")
  const dist = join(tmp, 'dist')
  mkdirSync(join(dist, 'assets'), { recursive: true })
  writeFileSync(join(dist, 'index.html'), '<head></head>the deck')
  writeFileSync(join(dist, 'assets/a.js'), 'let deck')
  writeFileSync(join(dist, 'assets/a.js.map'), 'source')
  process.env.SLIDELAB_DECKS = join(tmp, 'ext')
  server = await startReviewServer({
    deck: () => withoutPrivateSlides(findDeckEntry('rdeck')), deckName: 'rdeck', shownDir: 'ext/rdeck', password: PASSWORD, copy: readCopy(dist, 'b1'), now: () => clock,
  })
  const r = await login(PASSWORD)
  cookie = String(r.headers['set-cookie']).split(';')[0]!
})
afterAll(async () => {
  await server.stop()
  if (was === undefined) delete process.env.SLIDELAB_DECKS
  else process.env.SLIDELAB_DECKS = was
  rmSync(tmp, { recursive: true, force: true })
})

describe('without the password', () => {
  it('gets nothing, from loopback too', async () => {
    for (const p of ['/', '/index.html', '/assets/a.js', '/__lab/api/comments?deck=rdeck', '/src/main.tsx', '/@fs/etc/passwd', '/..%2f..%2fetc%2fpasswd']) {
      const r = await send('GET', p)
      expect([p, r.status]).toEqual([p, 401])
      expect(r.body).not.toMatch(/deck/)
    }
    expect((await send('POST', '/__lab/api/comments', { origin: origin(), 'content-type': 'application/json' }, JSON.stringify(comment()))).status).toBe(401)
    expect((await send('GET', '/', { cookie: '__Host-lab_review=guess' })).status).toBe(401)
  })
  it('cannot sign in from another page or under another host name', async () => {
    expect((await login(PASSWORD, { origin: 'https://evil.example' })).status).toBe(403)
    expect((await send('GET', '/', { host: 'evil.example', cookie })).status).toBe(421)
  })
  it('has to wait after five wrong tries, and somebody else does not', async () => {
    const me = { 'cf-connecting-ip': '1.1.1.1' }
    for (let i = 0; i < LIMITS.tries; i++) expect((await login(`wrong ${i}`, me)).status).toBe(401)
    expect((await login(PASSWORD, me)).status).toBe(429)
    expect((await login(PASSWORD, { 'cf-connecting-ip': '2.2.2.2' })).status).toBe(303)
    clock += LIMITS.lockMs + 1
    expect((await login(PASSWORD, me)).status).toBe(303)
  })
  it('sets a cookie that scripts and plain http cannot read', async () => {
    expect(String((await login(PASSWORD)).headers['set-cookie'])).toMatch(/^__Host-.*HttpOnly; Secure; SameSite=Lax/)
  })
})

describe('with the password', () => {
  it('gets the build and only the build', async () => {
    const home = await send('GET', '/', { cookie })
    expect(home.status).toBe(200)
    expect(home.body).toContain('name="lab-build" content="b1"')
    const js = await send('GET', '/assets/a.js', { cookie })
    expect(js.status).toBe(200)
    expect(js.headers['cache-control']).toMatch(/private/) // a shared cache would hand it out without the password
    for (const p of ['/assets/a.js.map', '/src/main.tsx', '/package.json', '/@fs/etc/passwd', '/assets/..%2f..%2f..%2fetc%2fpasswd', '/team.private.json', '/__lab/api/decks', '/__lab/api/comments?deck=other']) {
      expect([p, (await send('GET', p, { cookie })).status]).toEqual([p, 404])
    }
  })
  it('loses the session after its time', async () => {
    clock += LIMITS.sessionMs + 1
    expect((await send('GET', '/', { cookie })).status).toBe(401)
    cookie = String((await login(PASSWORD)).headers['set-cookie']).split(';')[0]!
  })
  it('can comment, reply, mark done and reopen, and nothing else', async () => {
    const made = await post(comment({ text: 'Make it <b>blue</b>\u001b[31m' }))
    expect(made.status).toBe(201)
    const c = JSON.parse(made.body).comment
    expect(c).toMatchObject({ text: 'Make it <b>blue</b>[31m', from: 'review', status: 'open' })
    const at = `/__lab/api/comments/rdeck/${c.id}`
    expect(JSON.parse((await post({ author: 'Ana', text: 'ok', status: 'done' }, `${at}/reply`)).body).comment.status).toBe('done')
    expect(JSON.parse((await post({ author: 'Ana', text: '', status: 'open' }, `${at}/reply`)).body).comment.status).toBe('open')
    expect((await post({ author: 'Ana', text: 'x', status: 'wontfix' }, `${at}/reply`)).status).toBe(400)
    expect((await post({ author: 'Ana', text: 'x' }, `${at}/edit`)).status).toBe(404)
    expect((await post(comment({ deck: 'other' }))).status).toBe(404)
    expect((await post(comment({ slide: 'names' }))).status).toBe(404)
    expect((await post(comment({ text: 'x'.repeat(LIMITS.text + 1) }))).status).toBe(413)
    expect((await post(comment(), undefined, { origin: 'https://evil.example' })).status).toBe(403)
  })
  it('cannot read a file by naming it as the place of a comment', async () => {
    clock += 61_000
    for (const src of ['/etc/passwd:1:1', '../../../../etc/passwd:1:1', 'ext/rdeck/team.private.json:1:1', 'ext/rdeck/../../dist/index.html:1:1']) {
      const r = await post(comment({ target: { ...comment().target, src, own: src, via: [`X@${src}`] } }))
      expect(r.status).toBe(201)
      const t = JSON.parse(r.body).comment.target
      expect(t.src).toBe('ext/rdeck/slides/010-intro.tsx:1:1')
      expect([t.own, t.via, t.line]).toEqual([undefined, [], undefined])
    }
    expect(JSON.stringify(listComments(findDeckEntry('rdeck')).comments)).not.toMatch(/root:|SECRET/)
  })
  it('is stopped when it writes too much at once', async () => {
    clock += 61_000
    for (let i = 0; i < LIMITS.writesPerMinute; i++) expect((await post(comment())).status).toBe(201)
    expect((await post(comment())).status).toBe(429)
  })
})

describe('around it', () => {
  it('knows which slides a change touches, so that only their viewers get a new page', () => {
    const dir = join(tmp, 'ext/rdeck')
    writeFileSync(join(dir, 'part.ts'), 'export const a = 1\n')
    writeFileSync(join(dir, 'slides/030-more.tsx'), "import { a } from '../part.ts'\n")
    const look = () => slideVersions([withoutPrivateSlides(findDeckEntry('rdeck'))])
    const before = look()
    expect(Object.keys(before)).toEqual(['rdeck/intro', 'rdeck/more'])
    writeFileSync(join(dir, 'part.ts'), 'export const a = 2\n')
    const after = look()
    expect(after['rdeck/intro']).toBe(before['rdeck/intro'])
    expect(after['rdeck/more']).not.toBe(before['rdeck/more'])
    rmSync(join(dir, 'slides/030-more.tsx'))
  })
  it('the dev server reads no file outside the decks for a comment either', () => {
    for (const f of ['/etc/passwd', '../../etc/passwd', 'package.json', '.lab/review/password.txt', 'ext/rdeck/team.private.json', 'ext/../../x.tsx']) expect([f, absoluteFile(f)]).toEqual([f, null])
    expect(readFileSync(absoluteFile('ext/rdeck/slides/010-intro.tsx')!, 'utf8')).toBe('<h1 />\n')
    expect(absoluteFile('src/main.tsx')).toMatch(/src\/main\.tsx$/)
  })
  it('pdf.first puts a slide at the front of the PDF, and says when there is no such slide', () => {
    const slide = (id: string) => ({ id, steps: ['main'], pdf: 'last' }) as SlideListing
    const deck = { id: 'd', slides: [slide('cover'), slide('names'), slide('end')] }
    expect(pagesOf(deck).map((p) => p.slide)).toEqual(['cover', 'names', 'end'])
    expect(pagesOf({ ...deck, pdf: { first: ['names'] } }).map((p) => p.slide)).toEqual(['names', 'cover', 'end'])
    expect(() => pagesOf({ ...deck, pdf: { first: ['nmaes'] } })).toThrow(/nmaes/)
  })
})
