// How this window was opened. Read once: the address does not change under a page.
const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search)

/** `?presenter`: the presenter window (notes, next step, timer). */
export const isPresenterWindow = q.has('presenter')
/** `?record`: for a screen recorder. No tool bar, no help, no comment pins, no cursor unless the laser is on. Keys still work. */
export const isRecording = q.has('record')
/** `?mode=still`: inspect, export and thumbnails. Nothing of the shell's own is drawn. */
export const isStill = q.get('mode') === 'still'

/** `?remote`: a paired tablet or phone, served by `lab present`. */
export const isRemote = q.has('remote')
/** Set by `lab present` in the pages it serves: the name of the deck it is showing. Absent in the dev server and in built sites. */
export const relayDeck: string | null = typeof window === 'undefined' ? null : ((window as unknown as { __SLIDELAB_RELAY?: string }).__SLIDELAB_RELAY ?? null)
