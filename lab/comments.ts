import { closeSync, existsSync, linkSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { resolve, sep } from 'node:path'
import { byTime, isCommentId, parseSrc } from '../src/shell/comment-types.ts'
import type { CommentReply, CommentStatus, DesignComment, NewComment } from '../src/shell/comment-types.ts'
import { slideIdFromFile } from '../src/core/paths.ts'
import { LabError } from './errors.ts'
import { deckRoots, displayPath, repoRoot, scanDecks } from './roots.ts'
import type { DeckEntry } from './roots.ts'

// Design comments: one JSON file per comment in decks/<deck>/comments/, so two people (or an agent and a person) never
// edit the same file by accident, and git merges them without conflicts.
//
// Rules that keep a comment from ever being lost:
//  - A new comment gets a fresh name and is created exclusively (link or O_EXCL), so it can never replace another.
//  - Every change takes a short lock on that one comment, reads the file again, changes it and renames a finished temp
//    file over it. A reader sees the old or the new file, never half of one. Replies are appended to a list.
//  - A file that cannot be read is reported, never skipped silently and never overwritten.

const LOCK_STALE_MS = 15_000
const LOCK_WAIT_MS = 10_000
const nap = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export const commentsDirOf = (deck: DeckEntry): string => resolve(deck.dir, 'comments')
const fileOf = (deck: DeckEntry, id: string): string => resolve(commentsDirOf(deck), `${id}.json`)

export function findDeckEntry(deckId: string, entries: DeckEntry[] = scanDecks(deckRoots())): DeckEntry {
  const d = entries.find((e) => e.id === deckId)
  if (!d) throw new LabError(`No deck "${deckId}". Decks: ${entries.map((e) => e.id).join(', ') || '(none)'}`)
  return d
}

/** Write a file so that nobody ever sees half of it. */
export function writeAtomic(file: string, data: string | Buffer): void {
  const tmp = `${file}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`
  writeFileSync(tmp, data)
  renameSync(tmp, file)
}

// ---- reading ----

export interface Listing { comments: DesignComment[]; broken: { file: string; error: string }[] }

export function listComments(deck: DeckEntry): Listing {
  const dir = commentsDirOf(deck)
  const out: DesignComment[] = []
  const broken: Listing['broken'] = []
  if (!existsSync(dir)) return { comments: out, broken }
  for (const f of readdirSync(dir).sort()) {
    if (!f.endsWith('.json') || f.startsWith('.')) continue
    try {
      const c = JSON.parse(readFileSync(resolve(dir, f), 'utf8')) as DesignComment
      if (!c || typeof c !== 'object' || !isCommentId(c.id) || `${c.id}.json` !== f || typeof c.text !== 'string') throw new Error('not a comment')
      out.push({ ...c, replies: Array.isArray(c.replies) ? c.replies : [] })
    } catch (e) {
      broken.push({ file: displayPath(resolve(dir, f), deckRoots()), error: e instanceof Error ? e.message : String(e) })
    }
  }
  return { comments: out.sort(byTime), broken }
}

/** A comment by id or by the start of its id, in one deck or in all. */
export function findComment(entries: DeckEntry[], idOrPrefix: string, deckId?: string): { deck: DeckEntry; comment: DesignComment } {
  const want = idOrPrefix.trim().toLowerCase()
  if (!want) throw new LabError('Which comment? Give its id (npx lab comments --all lists them).')
  const hits: { deck: DeckEntry; comment: DesignComment }[] = []
  for (const deck of entries.filter((e) => !deckId || e.id === deckId)) {
    for (const comment of listComments(deck).comments) if (comment.id === want || comment.id.startsWith(want)) hits.push({ deck, comment })
  }
  const exact = hits.filter((h) => h.comment.id === want)
  if (exact.length === 1) return exact[0]!
  if (hits.length === 0) throw new LabError(`No comment "${idOrPrefix}"${deckId ? ` in deck ${deckId}` : ''}. npx lab comments --all lists them.`)
  if (hits.length > 1) throw new LabError(`"${idOrPrefix}" fits ${hits.length} comments (${hits.map((h) => h.comment.id).join(', ')}). Give more of the id.`)
  return hits[0]!
}

// ---- creating ----

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789' // no look-alikes, so an id can be typed from a screen

function newId(): string {
  const bytes = randomBytes(6)
  let s = ''
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length]
  return `c${s}`
}

/** Read the source line a target points at, so a moved line can be found again later. */
export function sourceLine(src: string): string | undefined {
  const at = parseSrc(src)
  if (!at) return undefined
  const abs = absoluteFile(at.file)
  if (!abs) return undefined
  try {
    const line = readFileSync(abs, 'utf8').split('\n')[at.line - 1]
    return line === undefined ? undefined : line.trim().slice(0, 240)
  } catch {
    return undefined
  }
}

/** "decks/ev/slides/x.tsx" or "<root folder>/ev/slides/x.tsx" -> the real file, or null when it is not in a deck folder or the repo. */
export function absoluteFile(shown: string): string | null {
  // The path comes from a browser: only the code of a deck or of SlideLab itself may be read through it, never any other file.
  if (!/\.[jt]sx?$/.test(shown)) return null
  const roots = deckRoots()
  const inside = (base: string, file: string) => file.startsWith(base + sep)
  const candidates = [resolve(repoRoot, shown)].filter((c) => inside(resolve(repoRoot, 'src'), c) || roots.some((r) => inside(r.path, c)))
  for (const r of roots) {
    const c = resolve(r.path, shown.slice(r.name.length + 1))
    if (shown.startsWith(`${r.name}/`) && inside(r.path, c)) candidates.unshift(c)
  }
  return candidates.find((c) => existsSync(c)) ?? null
}

export function createComment(deck: DeckEntry, input: NewComment, now = new Date(), from?: 'review'): DesignComment {
  const slideIds = deck.slides.map(slideIdFromFile)
  if (!slideIds.includes(input.slide)) throw new LabError(`Deck ${deck.id} has no slide "${input.slide}". Slides: ${slideIds.join(', ')}`)
  const dir = commentsDirOf(deck)
  mkdirSync(dir, { recursive: true })
  const at = now.toISOString()
  for (let attempt = 0; attempt < 20; attempt++) {
    const id = newId()
    const comment: DesignComment = {
      v: 1, id, deck: deck.id, slide: input.slide, step: input.step, status: 'open', author: input.author, createdAt: at, updatedAt: at,
      text: input.text, target: { ...input.target, line: sourceLine(input.target.src) }, point: input.point, replies: [], ...(from ? { from } : {}),
    }
    const final = fileOf(deck, id)
    const tmp = `${final}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`
    writeFileSync(tmp, `${JSON.stringify(comment, null, 2)}\n`)
    try {
      linkSync(tmp, final) // fails if the name exists: nothing is ever replaced
      rmSync(tmp, { force: true })
      return comment
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code
      if (code === 'EEXIST') {
        rmSync(tmp, { force: true })
        continue
      }
      // A file system without hard links: create the name exclusively and write into it.
      try {
        const fd = openSync(final, 'wx')
        closeSync(fd)
        renameSync(tmp, final)
        return comment
      } catch (e2) {
        rmSync(tmp, { force: true })
        if ((e2 as NodeJS.ErrnoException).code !== 'EEXIST') throw e2
      }
    }
  }
  throw new LabError('Could not find a free comment name after 20 tries.')
}

// ---- changing ----

async function withLock<T>(file: string, fn: () => T | Promise<T>): Promise<T> {
  const lock = `${file}.lock`
  const start = Date.now()
  for (;;) {
    try {
      const fd = openSync(lock, 'wx')
      closeSync(fd)
      break
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
      try {
        if (Date.now() - statSync(lock).mtimeMs > LOCK_STALE_MS) renameSync(lock, `${lock}.stale-${randomBytes(3).toString('hex')}`) // only one taker wins this rename
      } catch {
        /* gone already */
      }
      for (const f of staleLeftovers(lock)) rmSync(f, { force: true })
      if (Date.now() - start > LOCK_WAIT_MS) throw new LabError(`Comment file is busy (${lock}). Try again; if it stays, delete that .lock file.`)
      await nap(15 + Math.random() * 30)
    }
  }
  try {
    return await fn()
  } finally {
    rmSync(lock, { force: true })
  }
}

function staleLeftovers(lock: string): string[] {
  const dir = resolve(lock, '..')
  const base = lock.slice(dir.length + 1)
  try {
    return readdirSync(dir).filter((f) => f.startsWith(`${base}.stale-`)).map((f) => resolve(dir, f))
  } catch {
    return []
  }
}

/** Read the comment again under its lock, let `change` alter it, write it back whole. Nothing else can slip in between. */
export async function updateComment(deck: DeckEntry, id: string, change: (c: DesignComment) => void): Promise<DesignComment> {
  if (!isCommentId(id)) throw new LabError(`Bad comment id "${id}"`)
  const file = fileOf(deck, id)
  if (!existsSync(file)) throw new LabError(`No comment ${id} in deck ${deck.id}`)
  return withLock(file, () => {
    const c = JSON.parse(readFileSync(file, 'utf8')) as DesignComment
    c.replies = Array.isArray(c.replies) ? c.replies : []
    change(c)
    c.updatedAt = new Date().toISOString()
    writeAtomic(file, `${JSON.stringify(c, null, 2)}\n`)
    return c
  })
}

export interface ReplyInput { author: string; text: string; kind?: CommentReply['kind']; status?: CommentStatus; from?: 'review' }

const clean = (s: string, max: number) => s.trim().slice(0, max)

/** Add a note to the thread; `status` also moves the comment to that state (done, reopen, wontfix). */
export async function addReply(deck: DeckEntry, id: string, input: ReplyInput): Promise<DesignComment> {
  const text = clean(input.text ?? '', 20000)
  const author = clean(input.author ?? '', 60)
  const kind = input.kind ?? 'reply'
  if (!author) throw new LabError('Who is writing? Give an author name.')
  if (!text && kind === 'reply') throw new LabError('Nothing to say: the reply is empty.')
  return updateComment(deck, id, (c) => {
    c.replies.push({ id: `r${randomBytes(4).toString('hex')}`, author, at: new Date().toISOString(), text, kind, ...(input.from ? { from: input.from } : {}) })
    if (kind === 'done') c.status = 'done'
    else if (kind === 'wontfix') c.status = 'wontfix'
    else if (kind === 'reopen') c.status = 'open'
  })
}

export const markDone = (deck: DeckEntry, id: string, author: string, note: string) => addReply(deck, id, { author, text: note, kind: 'done' })
export const reopen = (deck: DeckEntry, id: string, author: string, note: string) => addReply(deck, id, { author, text: note, kind: 'reopen' })

export async function setScreenshot(deck: DeckEntry, id: string, result: { file: string } | { error: string }): Promise<void> {
  await updateComment(deck, id, (c) => {
    if ('file' in result) {
      c.screenshot = result.file
      delete c.screenshotError
    } else c.screenshotError = result.error.slice(0, 300)
  })
}

/** The author may change the words of their own comment (names are not logins: this is for mistakes, not for security). */
export async function editText(deck: DeckEntry, id: string, input: { author: string; text: string }): Promise<DesignComment> {
  const text = clean(input.text ?? '', 20000)
  if (!text) throw new LabError('The comment cannot be empty. Discard it instead.')
  return updateComment(deck, id, (c) => {
    if (c.author !== clean(input.author ?? '', 60)) throw new LabError(`Only ${c.author} can change this comment. Reply to it instead.`)
    if (c.text !== text) {
      c.text = text
      c.editedAt = new Date().toISOString()
    }
  })
}
