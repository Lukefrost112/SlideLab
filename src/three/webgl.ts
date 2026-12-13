// Can this browser draw the 3D scenes? three needs WebGL 2.

/** Ask a canvas for a WebGL 2 context and let it go again. Anything that goes wrong means no. */
export function probeWebgl(make: () => { getContext(kind: string): unknown }): boolean {
  try {
    const gl = make().getContext('webgl2') as { getExtension?(name: string): { loseContext?(): void } | null } | null
    if (!gl) return false
    gl.getExtension?.('WEBGL_lose_context')?.loseContext?.() // the probe must not use up one of the browser's few contexts
    return true
  } catch {
    return false
  }
}

let cached: boolean | null = null

/**
 * Live use only (the lab's clock never asks: with no WebGL it must fail, not show a picture).
 * `?webgl=off` pretends there is none, to see what a viewer without it sees.
 */
export function webglAvailable(): boolean {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('webgl') === 'off') return false
  cached ??= probeWebgl(() => document.createElement('canvas'))
  return cached
}

/** What three throws when it cannot make its renderer. Other errors are the slide's own and must stay loud. */
export function isNoWebglError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e)
  return /error creating webgl context|webgl\s*2?\s*(is\s*)?(not\s+(supported|available)|unavailable)/i.test(msg)
}
