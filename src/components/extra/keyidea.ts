// KeyIdea maths: split a sentence into plain and key words, and choose the biggest size that fits. Pure.

export interface Segment { text: string; key: boolean }

/** `A *heat path* is a chain` -> plain / key / plain. Throws on an odd number of `*` or an empty `**`. */
export function parseKey(source: string): Segment[] {
  const parts = source.split('*')
  if (parts.length % 2 === 0) throw new Error(`<KeyIdea> the sentence has an odd number of "*"; each key phrase goes between two: "heat is *carried away*". Got: ${source}`)
  const out: Segment[] = parts.map((text, i) => ({ text, key: i % 2 === 1 }))
  out.forEach((s) => { if (s.key && s.text.trim() === '') throw new Error('<KeyIdea> a key phrase between two "*" is empty') })
  return out.filter((s) => s.text !== '')
}

export const MAX_CHARS = 190
export const SIZES = [176, 152, 132, 116, 104, 92, 84, 76] as const

/** Plain text of the sentence, without the markers. */
export const plainText = (source: string) => parseKey(source).map((s) => s.text).join('')

/**
 * The biggest size (px) at which the sentence fits a w x h box, estimating a display face at 0.52 em per character and a line height of 1.04.
 * Throws when even the smallest size does not fit, saying how long the sentence may be.
 */
export function pickSize(chars: number, w: number, h: number): number {
  if (chars > MAX_CHARS) throw new Error(`<KeyIdea> the sentence is ${chars} characters; a key idea is at most ${MAX_CHARS}. Cut it, or split it over two slides.`)
  for (const s of SIZES) {
    const perLine = Math.floor(w / (0.52 * s))
    const lines = Math.ceil(chars / Math.max(1, perLine)) + 0.35 // words wrap early: allow a third of a line
    if (lines * s * 1.04 <= h) return s
  }
  throw new Error(`<KeyIdea> ${chars} characters do not fit in ${Math.round(w)} x ${Math.round(h)} px even at ${SIZES[SIZES.length - 1]} px. Shorten the sentence or give it more room.`)
}
