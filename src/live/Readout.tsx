import { useSyncExternalStore } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { LiveModel } from './model.ts'
import { formatNumber, formatRatio, SAME } from './format.ts'
import { useStoreFor } from './Model.tsx'

export interface ReadoutProps {
  /** Name of an output that is a number. */
  output: string
  of?: LiveModel<never, never> | LiveModel
  label?: ReactNode
  /** Default: the unit given in defineModel. */
  unit?: string
  /** Multiply before showing, to turn the model's units into the ones shown: seconds into minutes is 1 / 60. */
  scale?: number
  size?: 'hero' | 'large' | 'medium'
  /** Significant figures, default 3. */
  sig?: number
  /** Fixed number of decimals instead. */
  decimals?: number
  /** Show how many times as large as a reference this is: `true` for the current step's own value (changes as soon as somebody drags), or a step id: `vs="base"` gives "x4.0 vs base". */
  vs?: boolean | string
  /** What to show when the model says the thing does not happen (null). Default a dash. */
  none?: string
  /** Colour the number red while this is true: a limit that was crossed. */
  alert?: (shown: number) => boolean
}

/** One big number that follows the model. The box is as wide as the widest value it will show, so nothing around it moves. */
export function Readout(props: ReadoutProps) {
  const store = useStoreFor(props.of, 'Readout')
  const name = props.output
  if (!store.model.inputNames.length || !(name in store.getSnapshot().outputs)) {
    throw new Error(`<Readout output="${name}"> is not an output of the model "${store.model.id}". It has: ${Object.keys(store.getSnapshot().outputs).join(', ')}`)
  }
  const pick = (o: Record<string, unknown>): number | null => {
    const v = o[name]
    if (v !== null && typeof v !== 'number') throw new Error(`<Readout output="${name}"> needs a number, but this output is a curve. Draw it with <Plot>.`)
    return v
  }
  const value = useSyncExternalStore(store.subscribe, () => pick(store.getSnapshot().outputs))
  const ref = useSyncExternalStore(store.subscribe, () => (props.vs === undefined || props.vs === false ? null : pick(props.vs === true ? store.reference() : store.outputsAtStep(props.vs))))
  const k = props.scale ?? 1
  const unit = props.unit ?? store.model.units[name]
  const none = props.none ?? '–'
  const fmt = (v: number) => formatNumber(v * k, { sig: props.sig, decimals: props.decimals })
  const shown = value === null ? none : fmt(value)
  const range = store.model.ranges[name]
  // as wide as the widest number it can show (not the words for "does not happen": those may be wider and then the box just grows)
  const widest = Math.max(...(range ? [fmt(range[0]), fmt(range[1]), ...(value === null ? [] : [shown])].map((s) => s.length) : [shown.length]))
  const ratio = props.vs && value !== null && ref !== null ? formatRatio(value, ref) : null
  const against = props.vs === true ? 'step' : props.vs
  const alert = value !== null && props.alert?.(value * k) === true
  const size = props.size ?? 'large'
  return (
    <div className={`sl-readout sl-readout-${size}`} data-live-readout={name} data-alert={alert || undefined}>
      {props.label !== undefined && <div className="sl-readout-label">{props.label}</div>}
      <div className="sl-readout-value">
        <b className="sl-num" style={{ minWidth: `${widest}ch` } as CSSProperties}>{shown}</b>
        {unit && value !== null && <i>{unit}</i>}
      </div>
      {props.vs && <div className="sl-readout-vs sl-num">{ratio === null || ratio === SAME ? '\u00a0' : `${ratio} vs ${against}`}</div>}
    </div>
  )
}
