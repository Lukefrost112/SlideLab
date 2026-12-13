import type { ReactNode } from 'react'

/**
 * Lets a picture that was laid out for a given size use the room it is given: finds the largest scale k (up to `max`) at which the
 * picture still fits the box when laid out at (width / k) x (height / k), and shows it enlarged by k. Text grows with it, so nothing
 * gets smaller than it was; at k = 1 the picture is laid out at the real size and may refuse, as before.
 * `fits` must be pure: the same sizes always give the same answer.
 */
export function pickGrow(width: number, height: number, max: number, fits: (w: number, h: number) => boolean): number {
  for (let k = max; k > 1.0001; k -= 0.05) {
    const kk = Math.round(k * 100) / 100
    if (fits(width / kk, height / kk)) return kk
  }
  return 1
}

export function Grow(props: { width: number; height: number; max?: number; fits: (w: number, h: number) => boolean; children: (w: number, h: number) => ReactNode }) {
  const k = pickGrow(props.width, props.height, props.max ?? 1.5, props.fits)
  if (k === 1) return <>{props.children(props.width, props.height)}</>
  return (
    <div style={{ position: 'relative', width: props.width, height: props.height }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: props.width / k, height: props.height / k, transform: `scale(${k})`, transformOrigin: '0 0' }}>
        {props.children(props.width / k, props.height / k)}
      </div>
    </div>
  )
}
