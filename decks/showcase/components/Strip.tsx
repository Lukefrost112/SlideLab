import type { ReactNode } from 'react'
import { Morph } from 'slidelab'
import { rampGradient } from './ramp.ts'

// A horizontal piece of the thermal ramp: the thermometer laid on its side. `x0` is the left edge in stage pixels,
// `width` its width, `from` and `to` the temperatures at its ends.
export function stripX(t: number, x0: number, width: number, from: number, to: number) {
  return x0 + ((t - from) / (to - from)) * width
}

export function Strip(props: { x0: number; width: number; top: number; height: number; from: number; to: number; children?: ReactNode }) {
  return (
    <div className="sc-abs" style={{ left: props.x0, top: props.top, width: props.width, height: props.height, background: rampGradient(props.from, props.to, 'to right') }}>
      {props.children}
    </div>
  )
}

/** The comfort window as an outline. The same id on two slides makes it travel from one to the other. */
export function WindowFrame(props: { left: number; top: number; width: number; height: number; thick?: number }) {
  return (
    <Morph
      id="window"
      className="sc-window"
      style={{ position: 'absolute', left: props.left, top: props.top, width: props.width, height: props.height, border: `${props.thick ?? 6}px solid var(--color-fg)`, boxSizing: 'border-box' }}
    />
  )
}
