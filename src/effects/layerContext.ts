import { createContext, useContext } from 'react'

/** Set by SlideSwitcher around each mounted slide while presenting. Absent in stills, exports and thumbnails. */
export interface LayerInfo {
  key: number
  /** Seconds an intro animation should wait so that it starts as the slide arrives, not while it is still sliding in. */
  enterDelay: number
  isTarget(): boolean
}

export const LayerContext = createContext<LayerInfo | null>(null)

export function useLayer(): LayerInfo | null {
  return useContext(LayerContext)
}

/** Intro animations add this to their own delay. */
export function useEnterDelay(): number {
  return useContext(LayerContext)?.enterDelay ?? 0
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}
