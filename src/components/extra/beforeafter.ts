// BeforeAfter: pointer and keyboard maths. Pure, so a drag under a scaled stage can be tested without a browser.

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/**
 * The divider position (0 to 1, from the left edge) for a pointer at `clientX`. Both the pointer and the box are in
 * screen pixels, so when the stage is scaled by CSS the scale cancels: a box drawn 1920 wide at scale 0.5 is 960 on screen
 * and a pointer 480 px in is at 0.5 either way. `grab` is how far the pointer was from the divider when the drag began
 * (as a fraction), so the divider does not jump to the pointer.
 */
export function splitFromPointer(clientX: number, box: { left: number; width: number }, grab = 0): number {
  if (!(box.width > 0)) return 0.5
  return clamp01((clientX - box.left) / box.width - grab)
}

export type SplitKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'PageUp' | 'PageDown' | 'Home' | 'End'
export const SPLIT_KEYS: readonly string[] = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']

/** New position after a key: arrows move by 5 percent points, Page keys by 20, Home and End go to the ends. Other keys return null. */
export function splitFromKey(split: number, key: string): number | null {
  switch (key) {
    case 'ArrowLeft': case 'ArrowDown': return clamp01(split - 0.05)
    case 'ArrowRight': case 'ArrowUp': return clamp01(split + 0.05)
    case 'PageDown': return clamp01(split - 0.2)
    case 'PageUp': return clamp01(split + 0.2)
    case 'Home': return 0
    case 'End': return 1
    default: return null
  }
}

/** Opacity of a corner label: fades out as the divider comes within `room` pixels of it. */
export function labelFade(sidePx: number, room: number, soft = 90): number {
  return clamp01((sidePx - room) / soft)
}
