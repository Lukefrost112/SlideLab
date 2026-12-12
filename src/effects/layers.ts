// The bookkeeping behind slide transitions, as plain data so it can be tested without a browser.
//
// While a transition runs, up to three slides are mounted ("layers"). Each has one number, `pos`:
//   0 = shown, -1 = gone to the earlier side of the deck, +1 = gone to the later side.
// Going forward the new (later) slide comes in from +1 and the old one leaves to -1; going back it is the same
// motion in reverse. A layer only ever moves toward the position its place in the deck gives it, so quick presses
// and reversals continue from wherever the pictures are instead of jumping.

export interface Layer {
  key: number // stable for the life of the mounted slide
  slideId: string
  index: number // position of the slide in the deck
  stepIndex: number
  epoch: number
  pos: number
}

export interface Target { slideId: string; index: number; stepIndex: number; epoch: number }

export type NavKind = 'initial' | 'step' | 'transition' | 'replace'

export interface NavResult { layers: Layer[]; targetKey: number; kind: NavKind }

export const MAX_LAYERS = 3

/** Where a layer is heading: 0 if it is the target, otherwise the side of the deck it is on. */
export function destination(layer: Layer, target: Layer): number {
  return layer.key === target.key ? 0 : Math.sign(layer.index - target.index)
}

export function presence(pos: number): number {
  return 1 - Math.min(1, Math.abs(pos))
}

/** The new set of layers after the presenter lands on `next`. Pure: `keys` hands out new layer keys. */
export function navigateLayers(layers: Layer[], targetKey: number | null, next: Target, keys: () => number): NavResult {
  const current = layers.find((l) => l.key === targetKey)
  if (!current) {
    const key = keys()
    return { layers: [{ key, ...next, pos: 0 }], targetKey: key, kind: 'initial' }
  }
  if (current.slideId === next.slideId) {
    if (current.epoch === next.epoch) {
      // Another step of the same slide: the slide itself moves its own content. Layers still on their way keep going.
      return { layers: layers.map((l) => (l.key === current.key ? { ...l, stepIndex: next.stepIndex } : l)), targetKey: current.key, kind: 'step' }
    }
    // Same slide mounted afresh (a driver asked for it): nothing to animate, nothing to keep.
    const key = keys()
    return { layers: [{ key, ...next, pos: 0 }], targetKey: key, kind: 'replace' }
  }
  const from = Math.sign(next.index - current.index) || 1
  let reused = layers.find((l) => l.slideId === next.slideId)
  let out: Layer[]
  if (reused) {
    const r = reused
    out = layers.map((l) => (l.key === r.key ? { ...l, stepIndex: next.stepIndex, epoch: next.epoch } : l))
  } else {
    reused = { key: keys(), ...next, pos: from }
    out = [...layers, reused]
  }
  // At most three slides at once: the one furthest from being shown goes at once.
  while (out.length > MAX_LAYERS) {
    const drop = [...out].filter((l) => l.key !== reused.key).sort((a, b) => Math.abs(b.pos) - Math.abs(a.pos) || a.key - b.key)[0]!
    out = out.filter((l) => l.key !== drop.key)
  }
  return { layers: out, targetKey: reused.key, kind: 'transition' }
}
