import { createReadStream, existsSync, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import { isCommentId, parseNewComment, STATUSES } from '../src/shell/comment-types.ts'
import { addReply, commentsDirOf, createComment, editText, findDeckEntry, listComments } from './comments.ts'
import { queueShot } from './comments-shot.ts'
import { LabError } from './errors.ts'
import { deckRoots, scanDecks } from './roots.ts'

// /__lab/api/comments...   Only the dev server has this. Writes must come from a page of the same origin and carry JSON,
// so another web page the same person has open cannot make comments through their browser.

export interface CommentsContext {
  /** Tell open pages that a deck's comments changed. */
  notify(deck: string): void
  /** Make the cropped pictures (false in tests that have no browser). */
  pictures: boolean
}

const MAX_BODY = 512 * 1024

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

/** True when the request names its own server as its origin. */
export function sameOrigin(req: Pick<IncomingMessage, 'headers'>): boolean {
  const origin = req.headers.origin
  const host = req.headers.host
  if (typeof origin !== 'string' || typeof host !== 'string') return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const c of req as AsyncIterable<Buffer>) {
    size += c.length
    if (size > MAX_BODY) throw new LabError('request too large')
    chunks.push(c)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new LabError('the body is not valid JSON')
  }
}

/** Returns true when the request was for comments (and has been answered). */
export async function handleComments(req: IncomingMessage, res: ServerResponse, route: string, query: URLSearchParams, origin: string, ctx: CommentsContext): Promise<boolean> {
  if (route !== '/api/comments' && !route.startsWith('/api/comments/')) return false
  try {
    const parts = route.split('/').slice(3).map(decodeURIComponent) // after /api/comments
    const method = req.method ?? 'GET'
    const entries = scanDecks(deckRoots())

    if (method === 'GET' && parts.length === 0) {
      const deck = findDeckEntry(query.get('deck') ?? '', entries)
      return send(res, 200, listComments(deck)), true
    }

    // the cropped picture: GET /api/comments/<deck>/<id>.png
    if (method === 'GET' && parts.length === 2 && parts[1]!.endsWith('.png')) {
      const deck = findDeckEntry(parts[0]!, entries)
      const id = parts[1]!.slice(0, -4)
      const file = resolve(commentsDirOf(deck), `${id}.png`)
      if (!isCommentId(id) || !existsSync(file) || !statSync(file).isFile()) return send(res, 404, { error: 'no picture yet' }), true
      res.setHeader('content-type', 'image/png')
      res.setHeader('cache-control', 'no-cache')
      createReadStream(file).pipe(res)
      return true
    }

    if (method !== 'POST') return send(res, 405, { error: 'use GET or POST' }), true
    if (!sameOrigin(req)) return send(res, 403, { error: 'comments can only be written from the page of this server' }), true
    if (!/^application\/json\b/.test(String(req.headers['content-type'] ?? ''))) return send(res, 415, { error: 'send JSON' }), true
    const body = (await readJson(req)) as Record<string, unknown>

    if (parts.length === 0) {
      const parsed = parseNewComment(body)
      if (!parsed.ok) return send(res, 400, { error: parsed.error }), true
      const deck = findDeckEntry(parsed.value.deck, entries)
      const comment = createComment(deck, parsed.value) // on disk before we answer
      ctx.notify(deck.id)
      if (ctx.pictures) void queueShot(origin, deck, comment, () => ctx.notify(deck.id))
      return send(res, 201, { comment }), true
    }

    // POST /api/comments/<deck>/<id>/reply  { author, text, status? }
    if (parts.length === 3 && parts[2] === 'reply') {
      const deck = findDeckEntry(parts[0]!, entries)
      const status = body.status
      if (status !== undefined && !STATUSES.includes(status as never) && status !== 'reopen') return send(res, 400, { error: 'status must be open, done or wontfix' }), true
      const kind = status === undefined ? 'reply' : status === 'done' ? 'done' : status === 'wontfix' ? 'wontfix' : 'reopen'
      const comment = await addReply(deck, parts[1]!, { author: String(body.author ?? ''), text: String(body.text ?? ''), kind })
      ctx.notify(deck.id)
      return send(res, 200, { comment }), true
    }
    // POST /api/comments/<deck>/<id>/edit  { author, text }
    if (parts.length === 3 && parts[2] === 'edit') {
      const deck = findDeckEntry(parts[0]!, entries)
      const comment = await editText(deck, parts[1]!, { author: String(body.author ?? ''), text: String(body.text ?? '') })
      ctx.notify(deck.id)
      return send(res, 200, { comment }), true
    }
    return send(res, 404, { error: `unknown comments endpoint ${route}` }), true
  } catch (e) {
    const status = e instanceof LabError ? 400 : 500
    return send(res, status, { error: e instanceof Error ? e.message : String(e) }), true
  }
}
