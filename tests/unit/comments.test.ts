import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { PNG } from 'pngjs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { addReply, createComment, findComment, listComments, markDone, reopen, updateComment } from '../../lab/comments.ts'
import { sameOrigin } from '../../lab/comments-api.ts'
import { formatComment, whatChanged, whereIs } from '../../lab/comments-format.ts'
import { cropAndFrame, cropFor } from '../../lab/comments-shot.ts'
import { deckRoots, repoRoot, scanDecks } from '../../lab/roots.ts'
import type { DeckEntry } from '../../lab/roots.ts'
import { parseNewComment, relocate } from '../../src/shell/comment-types.ts'
import type { NewComment } from '../../src/shell/comment-types.ts'

const run = promisify(execFile)
let tmp = ''
let deck: DeckEntry
const was = process.env.SLIDELAB_DECKS

const input = (over: Partial<NewComment> = {}): NewComment => ({
  deck: 'cdeck', slide: 'intro', step: 'main', text: 'Make it bigger', author: 'Ana',
  target: { src: 'ext/cdeck/slides/010-intro.tsx:3:5', via: [], box: { x: 10, y: 20, w: 300, h: 80 }, label: 'h1 in intro' },
  point: { x: 20, y: 30 }, ...over,
})

beforeAll(() => {
  tmp = mkdtempSync(join(tmpdir(), 'slidelab-comments-'))
  const root = join(tmp, 'ext')
  mkdirSync(join(root, 'cdeck/slides'), { recursive: true })
  writeFileSync(join(root, 'cdeck/deck.ts'), `export default {}\n`)
  writeFileSync(join(root, 'cdeck/slides/010-intro.tsx'), `import x from 'y'\n\n<h1 labsrc>Hello</h1>\n`)
  process.env.SLIDELAB_DECKS = root
  deck = scanDecks(deckRoots()).find((d) => d.id === 'cdeck')!
})
afterAll(() => {
  if (was === undefined) delete process.env.SLIDELAB_DECKS
  else process.env.SLIDELAB_DECKS = was
  rmSync(tmp, { recursive: true, force: true })
})

describe('input checking', () => {
  it('accepts a good comment and trims it', () => {
    const r = parseNewComment({ ...input(), text: '  hi  ' })
    expect(r.ok && r.value.text).toBe('hi')
  })
  it('says what is missing', () => {
    expect(parseNewComment({ ...input(), text: '   ' })).toEqual({ ok: false, error: 'the comment has no text' })
    expect(parseNewComment({ ...input(), author: '' })).toMatchObject({ ok: false })
    expect(parseNewComment({ ...input(), target: { src: 'a:1:1', via: [], box: { x: 'no' } } })).toMatchObject({ ok: false })
    expect(parseNewComment(null)).toMatchObject({ ok: false })
  })
})

describe('finding a moved line', () => {
  const file = ['a', 'b', '<Stat />', 'c']
  it('same line', () => expect(relocate(file, 3, '<Stat />')).toEqual({ status: 'same', line: 3 }))
  it('moved: the nearest copy wins', () => {
    expect(relocate(['x', 'x', ...file, '<Stat />'], 3, '<Stat />')).toEqual({ status: 'moved', line: 5 })
  })
  it('changed', () => expect(relocate(file, 3, '<Stat big />')).toEqual({ status: 'changed', line: 3 }))
  it('no snippet to compare', () => expect(relocate(file, 2, undefined)).toEqual({ status: 'unknown', line: 2 }))
  it('file shorter than the line', () => expect(relocate(file, 9, undefined)).toEqual({ status: 'gone', line: 9 }))
  it('whereIs corrects a src tag from the file as it is now', () => {
    const w = whereIs('somewhere/x.tsx:2:1', '<Stat />', () => ['', 'x', '<Stat />'])
    expect(w).toMatchObject({ line: 3, note: expect.stringContaining('moved') })
  })
})

describe('the store', () => {
  it('writes next to the deck, even outside the repo, and remembers the source line', () => {
    const c = createComment(deck, input())
    expect(existsSync(join(deck.dir, 'comments', `${c.id}.json`))).toBe(true)
    expect(deck.dir.startsWith(repoRoot)).toBe(false)
    expect(c.target.line).toBe('<h1 labsrc>Hello</h1>')
    expect(c.status).toBe('open')
  })
  it('refuses a slide the deck does not have', () => {
    expect(() => createComment(deck, input({ slide: 'nope' }))).toThrow(/no slide "nope"/)
  })
  it('80 comments made at once all survive, with different names', async () => {
    const before = listComments(deck).comments.length
    await Promise.all(Array.from({ length: 80 }, (_, i) => Promise.resolve().then(() => createComment(deck, input({ text: `n${i}` })))))
    const all = listComments(deck).comments
    expect(all.length - before).toBe(80)
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length)
  })
  it('replies and done from many writers at once are all kept', async () => {
    const c = createComment(deck, input({ text: 'race' }))
    await Promise.all([
      ...Array.from({ length: 25 }, (_, i) => addReply(deck, c.id, { author: `p${i}`, text: `r${i}` })),
      markDone(deck, c.id, 'agent', 'did it'),
      ...Array.from({ length: 5 }, (_, i) => addReply(deck, c.id, { author: `q${i}`, text: `s${i}` })),
    ])
    const got = findComment([deck], c.id).comment
    expect(got.replies).toHaveLength(31)
    expect(got.status).toBe('done')
    expect(new Set(got.replies.map((r) => r.id)).size).toBe(31)
  })
  it('done, reopen and the id prefix', async () => {
    const c = createComment(deck, input({ text: 'cycle' }))
    await markDone(deck, c.id, 'agent', 'fixed')
    expect(findComment([deck], c.id.slice(0, 5)).comment.status).toBe('done')
    await reopen(deck, c.id, 'Ana', 'still wrong')
    const got = findComment([deck], c.id).comment
    expect(got.status).toBe('open')
    expect(got.replies.map((r) => r.kind)).toEqual(['done', 'reopen'])
  })
  it('an unreadable file is reported, kept as it is, and does not hide the others', () => {
    const bad = join(deck.dir, 'comments', 'cbroken.json')
    writeFileSync(bad, '{ not json')
    const r = listComments(deck)
    expect(r.broken).toHaveLength(1)
    expect(r.broken[0]!.file).toContain('cbroken.json')
    expect(r.comments.length).toBeGreaterThan(0)
    expect(readFileSync(bad, 'utf8')).toBe('{ not json')
    rmSync(bad)
  })
  it('a lock left behind by a crashed process is taken over', async () => {
    const c = createComment(deck, input({ text: 'stale' }))
    const lock = join(deck.dir, 'comments', `${c.id}.json.lock`)
    writeFileSync(lock, '')
    const old = new Date(Date.now() - 60_000)
    utimesSync(lock, old, old)
    await updateComment(deck, c.id, (x) => void (x.text = 'edited'))
    expect(findComment([deck], c.id).comment.text).toBe('edited')
    expect(existsSync(lock)).toBe(false)
  })
  it('leaves no temp or lock files behind', () => {
    const left = readdirSync(join(deck.dir, 'comments')).filter((f) => !/^c[a-z0-9]+\.json$/.test(f))
    expect(left).toEqual([])
  })
  it('the command line and a second process can write to the same comment at once', async () => {
    const c = createComment(deck, input({ text: 'processes' }))
    const cli = (...a: string[]) => run(process.execPath, ['lab/cli.ts', 'comments', ...a], { cwd: repoRoot, env: process.env })
    await Promise.all([
      cli('reply', c.id, 'first question', '--as', 'agent-a'),
      cli('reply', c.id, 'second question', '--as', 'agent-b'),
      cli('done', c.id, 'finished', '--as', 'agent-c'),
      cli('reply', c.id, 'third question', '--as', 'agent-d'),
      addReply(deck, c.id, { author: 'Ana', text: 'from the page' }),
    ])
    const got = findComment([deck], c.id).comment
    expect(got.replies.map((r) => r.text).sort()).toEqual(['finished', 'first question', 'from the page', 'second question', 'third question'])
    expect(got.status).toBe('done')
  }, 30000)
  it('lab comments prints words, file, line, step and the thread', async () => {
    const c = createComment(deck, input({ text: 'Bigger please', step: 'later', target: { ...input().target, via: ['Stat@ext/cdeck/slides/010-intro.tsx:3:1'], own: 'src/components/text.tsx:41:9', text: 'Hello' } }))
    await addReply(deck, c.id, { author: 'agent', text: 'which size?' })
    const out = formatComment(findComment([deck], c.id).comment, deck, 1)
    expect(out).toContain('Bigger please')
    expect(out).toContain('@ later')
    expect(out).toContain('010-intro.tsx:3')
    expect(out).toContain('src/components/text.tsx')
    expect(out).toContain('Stat@ext/cdeck')
    expect(out).toContain('agent replied')
    const { stdout } = await run(process.execPath, ['lab/cli.ts', 'comments', '--deck', 'cdeck'], { cwd: repoRoot, env: process.env })
    expect(stdout).toContain(c.id)
    expect(stdout).toContain('npx lab comments done')
  }, 30000)
})

describe('watch', () => {
  it('reports new comments and other people\'s replies, not its own', () => {
    const base = (id: string, replies: { author: string }[], status = 'open') => ({ id, status, replies: replies.map((r, i) => ({ id: `r${i}`, author: r.author, at: '', text: 't', kind: 'reply' })) }) as never
    const first = whatChanged(null, [base('ca', [])], 'agent')
    expect(first.fresh).toEqual([])
    const next = whatChanged(first.seen, [base('ca', [{ author: 'Ana' }, { author: 'agent' }]), base('cb', [])], 'agent')
    expect(next.fresh.map((c) => c.id)).toEqual(['cb'])
    expect(next.notes).toEqual(['ca: Ana replied: t'])
  })
})

describe('the picture', () => {
  it('the crop keeps the element inside, is 16:9 and not smaller than 640x360', () => {
    const c = cropFor({ x: 1800, y: 1000, w: 100, h: 60 })
    expect(c.w / c.h).toBeCloseTo(16 / 9, 1)
    expect(c.x + c.w).toBeLessThanOrEqual(1920)
    expect(c.y + c.h).toBeLessThanOrEqual(1080)
    expect(c.x).toBeLessThanOrEqual(1800)
    expect(c.w).toBeGreaterThanOrEqual(640)
  })
  it('a big element shows the whole slide', () => expect(cropFor({ x: 100, y: 100, w: 1500, h: 800 })).toEqual({ x: 0, y: 0, w: 1920, h: 1080 }))
  it('draws the frame around the target and leaves the inside alone', () => {
    const full = new PNG({ width: 1920, height: 1080 })
    full.data.fill(0)
    for (let i = 3; i < full.data.length; i += 4) full.data[i] = 255
    const out = cropAndFrame(full, { x: 0, y: 0, w: 640, h: 360 }, { x: 100, y: 100, w: 200, h: 100 })
    const px = (x: number, y: number) => [...out.data.slice((y * 640 + x) * 4, (y * 640 + x) * 4 + 3)]
    expect(px(100 - 3, 150)).toEqual([255, 45, 149])
    expect(px(150, 150)).toEqual([0, 0, 0])
    expect(px(10, 10)).toEqual([0, 0, 0])
  })
})

describe('who may write', () => {
  it('only a page of the same server', () => {
    expect(sameOrigin({ headers: { origin: 'http://localhost:5173', host: 'localhost:5173' } })).toBe(true)
    expect(sameOrigin({ headers: { origin: 'http://evil.example', host: 'localhost:5173' } })).toBe(false)
    expect(sameOrigin({ headers: { host: 'localhost:5173' } })).toBe(false)
    expect(sameOrigin({ headers: { origin: 'null', host: 'localhost:5173' } })).toBe(false)
  })
})

void resolve
