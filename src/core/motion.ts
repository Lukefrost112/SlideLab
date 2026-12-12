// How much movement to show. One answer for transitions, effects, components and 3D.
//
// Presenting shows full motion by default, even when the system asks for less: in a deck the movement is part of what is being
// explained, each move is started by a key press, and laptops often have system animations off only to save power, without their
// owner knowing that a talk would change because of it. Anyone can ask for less: the `m` key, or ?motion=reduced in the address.
// ?motion=system follows the system setting. The `m` choice is remembered in this browser.

export type MotionMode = 'full' | 'reduced' | 'system'
const KEY = 'slidelab.motion'
const isMode = (v: unknown): v is MotionMode => v === 'full' || v === 'reduced' || v === 'system'

export function pickMotion(search: string, stored: string | null): MotionMode {
  const asked = new URLSearchParams(search).get('motion')
  return isMode(asked) ? asked : isMode(stored) ? stored : 'full'
}

let chosen: MotionMode | null = null // set by the key; wins over the address until the page is loaded again

function stored(): string | null {
  try { return localStorage.getItem(KEY) } catch { return null } // storage can be blocked, for example in a frame
}

export function systemAsksForLess(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false
  const mode = chosen ?? pickMotion(location.search, stored())
  return mode === 'reduced' || (mode === 'system' && systemAsksForLess())
}

/** Switch between full and reduced, remember it, and say which it is now. */
export function toggleMotion(): MotionMode {
  chosen = prefersReducedMotion() ? 'full' : 'reduced'
  try { localStorage.setItem(KEY, chosen) } catch { /* not remembered, still works */ }
  return chosen
}
