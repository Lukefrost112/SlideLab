import type { CommentTarget } from '../comment-types.ts'

// A comment being written is kept in the browser on every keystroke, so a reload (a changed slide file makes the page reload),
// a crash of the server or a lost network never costs the text. It is removed only when the server has the comment.

export interface Draft {
  deck: string
  slide: string
  step: string
  text: string
  target: CommentTarget
  point: { x: number; y: number }
  savedAt: number
}

const key = (deck: string) => `slidelab.comment-draft.${deck}`

export function saveDraft(d: Draft, storage: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    storage.setItem(key(d.deck), JSON.stringify(d))
  } catch {
    /* storage full or blocked: the text is still in the box */
  }
}

export function loadDraft(deck: string, storage: Pick<Storage, 'getItem'> = localStorage): Draft | null {
  try {
    const raw = storage.getItem(key(deck))
    if (!raw) return null
    const d = JSON.parse(raw) as Draft
    return d && typeof d.text === 'string' && d.target && d.deck === deck ? d : null
  } catch {
    return null
  }
}

export function clearDraft(deck: string, storage: Pick<Storage, 'removeItem'> = localStorage): void {
  try {
    storage.removeItem(key(deck))
  } catch {
    /* nothing to do */
  }
}

const AUTHOR = 'slidelab.author'
export const getAuthor = (): string => {
  try {
    return localStorage.getItem(AUTHOR) ?? ''
  } catch {
    return ''
  }
}
export const setAuthor = (name: string): void => {
  try {
    localStorage.setItem(AUTHOR, name.trim())
  } catch {
    /* ignore */
  }
}
