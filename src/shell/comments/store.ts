import { useSyncExternalStore } from 'react'
import { byTime } from '../comment-types.ts'
import type { DesignComment, NewComment } from '../comment-types.ts'

// The page's copy of a deck's comments. The files on disk are the truth: this asks the dev server for them when the page opens, when
// the server says they changed (WebSocket), every few seconds as a backstop, and when the window gets focus. Writes go to the server
// and are shown only after it has answered; nothing here is the only copy of a comment.

interface State { comments: DesignComment[]; broken: number; error: string | null; loaded: boolean }
const EMPTY: State = { comments: [], broken: 0, error: null, loaded: false }

const states = new Map<string, State>()
const listeners = new Set<() => void>()
const started = new Set<string>()

const get = (deck: string): State => states.get(deck) ?? EMPTY
function set(deck: string, next: State): void {
  const prev = get(deck)
  if (prev.error === next.error && prev.broken === next.broken && prev.loaded === next.loaded && JSON.stringify(prev.comments) === JSON.stringify(next.comments)) return
  states.set(deck, next)
  for (const fn of listeners) fn()
}

/** `lab review`: a built copy behind a password, with the same comments. It has no live connection, so this asks more often. */
export const isReview = import.meta.env.MODE === 'review'
const build = isReview ? document.querySelector('meta[name="lab-build"]')?.getAttribute('content') : null

/**
 * A newer version of the slides is there. It is loaded at once when the slide on show changed, and otherwise when the person goes to
 * another slide, so that work on slide 12 does not disturb somebody who looks at slide 1. Never while somebody is typing.
 * The address keeps the slide and the step.
 */
declare const __LAB_SLIDE_VERSIONS__: Record<string, string>
const onShow = () => location.hash.replace(/^#\/?/, '').split('/').slice(0, 2).join('/')
let waiting: { build: string; from: string } | null = null
function catchUp(): void {
  const at = document.activeElement
  if (at instanceof HTMLTextAreaElement || at instanceof HTMLInputElement) return // the next look is a moment away
  location.reload()
}
async function newer(latest: string | undefined): Promise<void> {
  if (!build || !latest || latest === build) return
  const here = onShow()
  if (waiting?.build !== latest) {
    const next = (await fetch('./slide-versions.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null), () => null)) as Record<string, string> | null
    if (!next || next[here] !== __LAB_SLIDE_VERSIONS__[here]) return catchUp()
    waiting = { build: latest, from: waiting?.from ?? here }
  }
}
if (isReview) setInterval(() => waiting && onShow() !== waiting.from && catchUp(), 250)

const api = (path: string) => `/__lab/api/comments${path}`

export async function refresh(deck: string): Promise<void> {
  try {
    const res = await fetch(`${api('')}?deck=${encodeURIComponent(deck)}`, { cache: 'no-store' })
    if (isReview && res.status === 401) return location.reload() // signed out: the password page
    const body = (await res.json()) as { comments?: DesignComment[]; broken?: unknown[]; error?: string; build?: string }
    if (!res.ok || !body.comments) throw new Error(body.error ?? `HTTP ${res.status}`)
    // Keep what we just wrote if the list was read a moment before the file appeared.
    set(deck, { comments: body.comments, broken: body.broken?.length ?? 0, error: null, loaded: true })
    void newer(body.build)
  } catch (e) {
    set(deck, { ...get(deck), error: `Cannot reach the ${isReview ? 'other computer' : 'dev server'} (${e instanceof Error ? e.message : String(e)})`, loaded: true })
  }
}

/** Start keeping `deck` fresh. Safe to call again. */
export function watchDeck(deck: string): void {
  if (started.has(deck)) return
  started.add(deck)
  void refresh(deck)
  import.meta.hot?.on('lab:comments', (d: { deck?: string }) => {
    if (d?.deck === deck) void refresh(deck)
  })
  setInterval(() => {
    if (!document.hidden) void refresh(deck)
  }, isReview ? 2000 : 4000)
  addEventListener('focus', () => void refresh(deck))
}

function merge(deck: string, c: DesignComment): void {
  const s = get(deck)
  const rest = s.comments.filter((x) => x.id !== c.id)
  set(deck, { ...s, comments: [...rest, c].sort(byTime), error: null })
}

async function post(path: string, body: unknown): Promise<DesignComment> {
  const res = await fetch(api(path), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const out = (await res.json().catch(() => ({}))) as { comment?: DesignComment; error?: string }
  if (!res.ok || !out.comment) throw new Error(out.error ?? `the server answered ${res.status}`)
  return out.comment
}

/** Throws with a sentence a person can read when the comment was not saved. */
export async function addComment(input: NewComment): Promise<DesignComment> {
  let c: DesignComment
  try {
    c = await post('', input)
  } catch (e) {
    throw new Error(`Not saved: ${e instanceof Error && e.message !== 'Failed to fetch' ? e.message : 'the server cannot be reached'}. Your text is kept; try again.`)
  }
  merge(input.deck, c)
  return c
}

export async function reply(deck: string, id: string, author: string, text: string, status?: 'open' | 'done' | 'wontfix'): Promise<void> {
  const c = await post(`/${encodeURIComponent(deck)}/${id}/reply`, { author, text, status })
  merge(deck, c)
}

export async function editComment(deck: string, id: string, author: string, text: string): Promise<void> {
  merge(deck, await post(`/${encodeURIComponent(deck)}/${id}/edit`, { author, text }))
}

export const pictureUrl = (c: DesignComment): string | null => (c.screenshot ? `/__lab/api/comments/${encodeURIComponent(c.deck)}/${c.id}.png?v=${encodeURIComponent(c.updatedAt)}` : null)

export function useComments(deck: string): State {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => get(deck),
  )
}
