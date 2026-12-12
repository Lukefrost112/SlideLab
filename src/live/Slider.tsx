import { useRef, useSyncExternalStore } from 'react'
import type { CSSProperties, KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { useStageScale } from '../core/preview.ts'
import { decimalsOf } from './model.ts'
import type { LiveModel } from './model.ts'
import { formatNumber, niceTicks } from './format.ts'
import { useStoreFor } from './Model.tsx'

export interface SliderProps {
  /** Name of the input, as in defineModel. */
  input: string
  /** Of which model, when more than one <Model> is around. Default: the innermost. */
  of?: LiveModel<never, never> | LiveModel
  /** Default: the input's label and unit. */
  label?: string
  unit?: string
  /** Words at values: `[{ value: 30, label: 'home charger' }]`. */
  marks?: { value: number; label: string }[]
  /** About how many numbered ticks; false for none. Default 6. */
  ticks?: number | false
  /** Show where the step's own value is while the handle is elsewhere. Default true. */
  ghost?: boolean
  /** A range to warn about: the track turns red inside it, and the fill turns red once the handle is in it. */
  danger?: [from: number, to: number]
}

// A click after a drag must not step the deck: Present listens for clicks on the whole window. A release far from the slider can
// put the click on another element, so the first click after a slider pointer-down is swallowed on its way down the page.
// Any pointer-down elsewhere disarms it first, so a click that has nothing to do with a slider always gets through.
let swallowNextClick = false
let guardInstalled = false
function installGuard(): void {
  if (guardInstalled || typeof window === 'undefined') return
  guardInstalled = true
  window.addEventListener('pointerdown', () => { swallowNextClick = false }, true)
  window.addEventListener('click', (e) => {
    if (!swallowNextClick) return
    swallowNextClick = false
    e.stopPropagation()
  }, true)
}

const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'])

/**
 * A handle for one input of the model. Drag, click the track, or use the keys when it has focus.
 * The deck keeps its own keys: a mouse or finger leaves no focus behind, and a focused slider lets go with Escape or Tab.
 */
export function Slider(props: SliderProps) {
  const store = useStoreFor(props.of, 'Slider')
  const name = props.input
  const def = store.model.inputs[name]
  if (!def) throw new Error(`<Slider input="${name}"> is not an input of the model "${store.model.id}". It has: ${store.model.inputNames.join(', ')}`)
  const value = useSyncExternalStore(store.subscribe, () => store.input(name))
  const home = useSyncExternalStore(store.subscribe, () => store.stepValue(name))
  const scale = useStageScale()
  const zone = useRef<HTMLDivElement>(null)
  const handle = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; dx: number } | null>(null)
  installGuard()

  // 44 screen pixels at least: the stage may be scaled down to a phone's width, so the handle grows by 1 / scale.
  const size = Math.max(72, Math.ceil(44 / scale))
  const hit = Math.max(96, size + 16)
  const span = def.max - def.min
  const frac = (v: number) => (v - def.min) / span
  const decimals = decimalsOf(def.step)
  const unit = props.unit ?? def.unit
  const text = formatNumber(value, { decimals })
  const widest = Math.max(formatNumber(def.min, { decimals }).length, formatNumber(def.max, { decimals }).length)

  /** Value under a pointer. getBoundingClientRect is in screen pixels and so is clientX, so the stage's CSS scale cancels out. */
  const valueAt = (clientX: number): number => {
    const el = zone.current!
    const r = el.getBoundingClientRect()
    const k = r.width / el.offsetWidth || 1
    const pad = (size / 2) * k
    const f = (clientX - r.left - pad) / Math.max(1, r.width - 2 * pad)
    return def.min + Math.min(1, Math.max(0, f)) * span
  }

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    swallowNextClick = true
    if (!store.interactive || (e.pointerType === 'mouse' && e.button !== 0)) return
    const el = zone.current!
    const r = el.getBoundingClientRect()
    const k = r.width / el.offsetWidth || 1
    const pad = (size / 2) * k
    const centre = r.left + pad + frac(value) * (r.width - 2 * pad)
    const onHandle = Math.abs(e.clientX - centre) <= (size / 2) * k
    drag.current = { id: e.pointerId, dx: onHandle ? centre - e.clientX : 0 } // grab the handle where it is, do not centre it under the pointer
    el.setPointerCapture(e.pointerId)
    store.drag(name, valueAt(e.clientX + drag.current.dx))
    e.preventDefault()
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) store.drag(name, valueAt(e.clientX + drag.current.dx))
  }
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== e.pointerId) return
    drag.current = null
    zone.current?.releasePointerCapture?.(e.pointerId)
    handle.current?.blur() // a pointer leaves no focus behind, or the next arrow key would move this instead of the deck
  }

  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      handle.current?.blur()
      e.stopPropagation()
      return
    }
    if (!KEYS.has(e.key) || e.metaKey || e.ctrlKey || e.altKey) return
    e.stopPropagation() // the deck's own listener is on the window: it never sees these keys
    e.preventDefault()
    if (!store.interactive) return
    const big = def.step * 10
    const delta = { ArrowRight: def.step, ArrowUp: def.step, ArrowLeft: -def.step, ArrowDown: -def.step, PageUp: big, PageDown: -big }[e.key]
    if (e.key === 'Home') store.drag(name, def.min)
    else if (e.key === 'End') store.drag(name, def.max)
    else if (delta !== undefined) store.drag(name, value + delta)
  }

  const f = frac(value)
  const showGhost = props.ghost !== false && Math.abs(home - value) > 0
  const ticks = props.ticks === false ? [] : niceTicks(def.min, def.max, props.ticks ?? 6)
  const dz = props.danger
  const style = { '--h': `${size}px`, '--hit': `${hit}px`, '--f': f, '--g': frac(home) } as CSSProperties
  const anchor = (v: number) => (frac(v) < 0.1 ? 'start' : frac(v) > 0.9 ? 'end' : 'mid')

  return (
    <div
      className="sl-slider"
      style={style}
      data-live-slider={name}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={() => store.reset(name)}
    >
      <div className="sl-slider-head">
        <span className="sl-slider-label">{props.label ?? def.label}</span>
        <span className="sl-slider-value sl-num">
          <b style={{ minWidth: `${widest}ch` }}>{text}</b>
          {unit && <i>{unit}</i>}
        </span>
      </div>
      {props.marks && (
        <div className="sl-slider-marks" aria-hidden>
          {props.marks.map((m) => (
            <span key={m.value} className="sl-slider-mark" data-anchor={anchor(m.value)} style={{ '--f': frac(m.value) } as CSSProperties}>{m.label}</span>
          ))}
        </div>
      )}
      <div ref={zone} className="sl-slider-zone" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div className="sl-slider-track">
          <div className="sl-slider-rail" />
          {dz && <div className="sl-slider-danger" style={{ left: `${frac(dz[0]) * 100}%`, width: `${(frac(dz[1]) - frac(dz[0])) * 100}%` }} />}
          <div className="sl-slider-fill" style={{ width: `${(dz ? Math.min(f, frac(dz[0])) : f) * 100}%` }} />
          {dz && f > frac(dz[0]) && <div className="sl-slider-fill sl-slider-fill-danger" style={{ left: `${frac(dz[0]) * 100}%`, width: `${(Math.min(f, frac(dz[1])) - frac(dz[0])) * 100}%` }} />}
          {showGhost && <div className="sl-slider-ghost" aria-hidden />}
          <div
            ref={handle}
            className="sl-slider-handle"
            role="slider"
            tabIndex={0}
            aria-label={props.label ?? def.label}
            aria-valuemin={def.min}
            aria-valuemax={def.max}
            aria-valuenow={value}
            aria-valuetext={`${text}${unit ? ` ${unit}` : ''}`}
            onKeyDown={key}
          />
        </div>
      </div>
      {ticks.length > 0 && (
        <div className="sl-slider-ticks" aria-hidden>
          {ticks.map((v) => (
            <span key={v} className="sl-slider-tick sl-num" style={{ '--f': frac(v) } as CSSProperties}>{formatNumber(v, { decimals: Math.max(0, decimalsOf(ticks[1]! - ticks[0]!)) })}</span>
          ))}
        </div>
      )}
    </div>
  )
}
