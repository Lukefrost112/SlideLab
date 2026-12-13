// What a design comment is. Pure data, no React and no Node: the browser, the dev server and the CLI all read it.

export type CommentStatus = 'open' | 'done' | 'wontfix'

export interface CommentBox { x: number; y: number; w: number; h: number }

/** What the comment points at. All positions are in 1920x1080 stage pixels. */
export interface CommentTarget {
  /** The line of the slide file that draws it, "path:line:col". Where an agent edits. */
  src: string
  /** When the element sits inside a shared component: the line inside that component. */
  own?: string
  /** Component uses that led to it, outermost first: "Stat@decks/ev/slides/030-cycle.tsx:22:5". */
  via: string[]
  box: CommentBox
  /** Text the element shows, shortened. */
  text?: string
  /** What the picker called it: "Stat in 030-cycle". */
  label: string
  /** 3D scene: the named part. */
  part?: string
  /** True for a free area drawn by dragging. */
  area?: boolean
  /** The source line as it was when the comment was made (filled in by the server), so a moved line can be found again. */
  line?: string
}

export interface CommentReply {
  id: string
  author: string
  at: string
  text: string
  /** 'done', 'reopen' and 'wontfix' are status changes with a note; 'reply' changes nothing. */
  kind: 'reply' | 'done' | 'reopen' | 'wontfix'
  /** Written through `lab review`: from outside this computer. */
  from?: 'review'
}

export interface DesignComment {
  v: 1
  id: string
  deck: string
  slide: string
  step: string
  status: CommentStatus
  author: string
  createdAt: string
  updatedAt: string
  text: string
  target: CommentTarget
  /** Where the pin sits, in stage pixels. */
  point: { x: number; y: number }
  replies: CommentReply[]
  /** Written through `lab review`: from outside this computer. A request about the look and words of the deck, nothing more. */
  from?: 'review'
  /** Set when the author changed the words after saving. */
  editedAt?: string
  /** File name of the cropped picture next to the comment file, once made. */
  screenshot?: string
  screenshotError?: string
}

/** What the browser sends to make a comment. The server adds id, dates, status and the source line. */
export interface NewComment {
  deck: string
  slide: string
  step: string
  text: string
  author: string
  target: CommentTarget
  point: { x: number; y: number }
}

export const STATUSES: CommentStatus[] = ['open', 'done', 'wontfix']
export const MAX_TEXT = 20000

const ID = /^[a-z0-9]{3,24}$/
export const isCommentId = (s: unknown): s is string => typeof s === 'string' && ID.test(s)

/** Clean a value from outside into a `NewComment`, or say what is wrong. */
export function parseNewComment(raw: unknown): { ok: true; value: NewComment } | { ok: false; error: string } {
  const o = (raw ?? {}) as Record<string, unknown>
  const str = (k: string, max: number): string | null => (typeof o[k] === 'string' && (o[k] as string).length <= max ? (o[k] as string) : null)
  const deck = str('deck', 80)
  const slide = str('slide', 120)
  const step = str('step', 120)
  const text = str('text', MAX_TEXT)?.trim()
  const author = str('author', 60)?.trim()
  if (!deck || !slide || !step) return { ok: false, error: 'deck, slide and step are required' }
  if (!text) return { ok: false, error: 'the comment has no text' }
  if (!author) return { ok: false, error: 'the comment has no author' }
  const t = (o.target ?? {}) as Record<string, unknown>
  const box = (t.box ?? {}) as Record<string, unknown>
  const nums = ['x', 'y', 'w', 'h'].map((k) => box[k])
  if (!nums.every((n) => typeof n === 'number' && Number.isFinite(n))) return { ok: false, error: 'target.box needs x, y, w and h as numbers' }
  if (typeof t.src !== 'string' || t.src.length > 400) return { ok: false, error: 'target.src is required' }
  const via = Array.isArray(t.via) ? t.via.filter((v): v is string => typeof v === 'string').slice(0, 20).map((v) => v.slice(0, 400)) : []
  const p = (o.point ?? {}) as Record<string, unknown>
  if (typeof p.x !== 'number' || typeof p.y !== 'number' || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return { ok: false, error: 'point needs x and y as numbers' }
  const short = (v: unknown, n: number) => (typeof v === 'string' && v ? v.slice(0, n) : undefined)
  return {
    ok: true,
    value: {
      deck, slide, step, text, author,
      point: { x: p.x, y: p.y },
      target: {
        src: t.src,
        own: short(t.own, 400),
        via,
        box: { x: nums[0] as number, y: nums[1] as number, w: nums[2] as number, h: nums[3] as number },
        text: short(t.text, 300),
        label: short(t.label, 200) ?? '',
        part: short(t.part, 120),
        area: t.area === true ? true : undefined,
      },
    },
  }
}

/** "path:line:col" -> parts. The path may itself contain colons. */
export function parseSrc(src: string): { file: string; line: number; col: number } | null {
  const m = /^(.*):(\d+):(\d+)$/.exec(src)
  return m ? { file: m[1]!, line: Number(m[2]), col: Number(m[3]) } : null
}

/**
 * Where the line a comment pointed at is now. The comment keeps the text of that line; if the file has changed since,
 * look for the same text near the old place. 'changed' means nothing like it is left: read the file around the old line.
 */
export function relocate(lines: string[], line: number, snippet: string | undefined): { status: 'same' | 'moved' | 'changed' | 'unknown' | 'gone'; line: number } {
  if (line < 1 || line > lines.length) return snippet ? findNear(lines, line, snippet) : { status: 'gone', line }
  if (!snippet) return { status: 'unknown', line }
  if (lines[line - 1]!.trim() === snippet.trim()) return { status: 'same', line }
  return findNear(lines, line, snippet)
}

function findNear(lines: string[], line: number, snippet: string): { status: 'moved' | 'changed'; line: number } {
  const want = snippet.trim()
  let best = -1
  for (let i = 0; i < lines.length; i++) {
    if (lines[i]!.trim() !== want) continue
    if (best < 0 || Math.abs(i + 1 - line) < Math.abs(best + 1 - line)) best = i
  }
  return best >= 0 ? { status: 'moved', line: best + 1 } : { status: 'changed', line }
}

/** Open comments first by time; used to number pins the same way in the page and in the CLI. */
export const byTime = (a: DesignComment, b: DesignComment): number => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1)
