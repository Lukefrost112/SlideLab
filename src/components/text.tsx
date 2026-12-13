import type { ComponentType, CSSProperties, ReactNode, SVGProps } from 'react'
import { Reveal } from '../core/steps.ts'
import type { Tone } from '../core/types.ts'
import { Panel } from './layout.tsx'
import { cx, oneOf, useReached } from './util.ts'

type Reachable = { at?: string }
const maybeReveal = (at: string | undefined, node: ReactNode, from?: { x?: number; y?: number }) => (at ? <Reveal at={at} from={from}>{node}</Reveal> : node)

/** The slide's main line. `size` picks the display scale: display (one huge phrase), title (default), heading. */
export function Title(props: { children: ReactNode; size?: 'display' | 'title' | 'heading'; as?: 'h1' | 'h2'; style?: CSSProperties }) {
  const size = oneOf('Title', 'size', props.size, ['display', 'title', 'heading'] as const, 'title')
  const Tag = props.as ?? 'h1'
  return (
    <Tag className={cx('sl-title', size !== 'title' && `sl-title-${size}`)} style={props.style}>
      {props.children}
    </Tag>
  )
}

/** One sentence under the title that says what the slide is about. Muted, one or two lines. */
export function Subtitle(props: { children: ReactNode; style?: CSSProperties }) {
  return <p className="sl-subtitle" style={props.style}>{props.children}</p>
}

/** Small label above a title: a section, a number, a date. Use it where it carries information, not on every slide. */
export function Kicker(props: { children: ReactNode }) {
  return <div className="sl-kicker">{props.children}</div>
}

/** Body text. */
export function Text(props: { children: ReactNode; size?: 'large' | 'body' | 'small'; muted?: boolean; max?: number | string; mono?: boolean; at?: string; style?: CSSProperties }) {
  const size = oneOf('Text', 'size', props.size, ['large', 'body', 'small'] as const, 'body')
  const node = (
    <p className={cx('sl-text', `sl-text-${size}`, props.muted && 'sl-muted', props.mono && 'sl-mono')} style={{ maxWidth: props.max, ...props.style }}>
      {props.children}
    </p>
  )
  return maybeReveal(props.at, node)
}

export type ListItem = ReactNode | { text: ReactNode; at?: string; note?: ReactNode }
const isObj = (i: ListItem): i is { text: ReactNode; at?: string; note?: ReactNode } =>
  typeof i === 'object' && i !== null && !Array.isArray(i) && 'text' in i && !('$$typeof' in i)

/**
 * A list. An item can be `{ text, at: 'stepId', note }` to appear at a step; plain items are always there.
 * `steps` gives one step id per item, as a shortcut for the same thing.
 */
export function List(props: { items: ListItem[]; ordered?: boolean; size?: 'body' | 'small' | 'large'; steps?: string[]; muted?: boolean }) {
  const size = oneOf('List', 'size', props.size, ['large', 'body', 'small'] as const, 'body')
  if (props.steps && props.steps.length !== props.items.length) {
    throw new Error(`<List> steps has ${props.steps.length} ids but items has ${props.items.length}`)
  }
  return (
    <div role="list" className={cx('sl-list', `sl-text-${size}`, props.ordered && 'sl-ordered', props.muted && 'sl-muted')}>
      {props.items.map((item, i) => {
        const at = props.steps?.[i] ?? (isObj(item) ? item.at : undefined)
        const body = isObj(item) ? item.text : item
        const note = isObj(item) ? item.note : undefined
        const li = (
          <div role="listitem" className="sl-li">
            <span className="sl-li-text">{body}</span>
            {note && <span className="sl-li-note">{note}</span>}
          </div>
        )
        return at ? (
          <Reveal key={i} at={at} from={{ x: 0, y: 16 }}>
            {li}
          </Reveal>
        ) : (
          <div key={i} style={{ display: 'contents' }}>{li}</div>
        )
      })}
    </div>
  )
}

const CALLOUT = { note: 'Note', good: 'Works', warning: 'Careful', danger: 'Fails' } as const
/** A boxed remark. The label says what kind it is, so colour is never the only signal. */
export function Callout(props: { kind?: keyof typeof CALLOUT; title?: string; children: ReactNode; at?: string }) {
  const kind = oneOf('Callout', 'kind', props.kind, Object.keys(CALLOUT) as (keyof typeof CALLOUT)[], 'note')
  return maybeReveal(
    props.at,
    <aside className={cx('sl-callout', `sl-callout-${kind}`)}>
      <div className="sl-callout-label">{props.title ?? CALLOUT[kind]}</div>
      <div className="sl-callout-body">{props.children}</div>
    </aside>,
  )
}

/** A quotation. `cite` is who said it. */
export function Quote(props: { children: ReactNode; cite?: ReactNode; size?: 'large' | 'body'; at?: string }) {
  return maybeReveal(
    props.at,
    <figure className={cx('sl-quote', props.size === 'body' && 'sl-quote-body')}>
      <blockquote>{props.children}</blockquote>
      {props.cite && <figcaption>{props.cite}</figcaption>}
    </figure>,
  )
}

export interface StatProps {
  value: number
  /** Where the number starts counting from (default 0). Counting happens when step `at` is reached; without `at` the final value shows. */
  from?: number
  at?: string
  decimals?: number
  prefix?: string
  unit?: string
  label: ReactNode
  /** Smaller line under the label: a source, a date, a condition. */
  note?: ReactNode
  size?: 'hero' | 'large' | 'medium' | number // a name, or the number's font size in pixels
  tone?: 'plain' | 'card'
}
const nf = (v: number, d: number) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })

/** One big number with a label. It counts up when its step is reached. */
export function Stat(props: StatProps) {
  const d = props.decimals ?? (Number.isInteger(props.value) && Number.isInteger(props.from ?? 0) ? 0 : 1)
  const from = props.from ?? 0
  const p = useReached(props.at, 0, 1, { duration: 1.4, ease: 'power2.out' })
  const shown = from + (props.value - from) * p
  const px = typeof props.size === 'number' ? props.size : undefined
  const size = px ? 'custom' : oneOf('Stat', 'size', props.size as 'hero' | 'large' | 'medium' | undefined, ['hero', 'large', 'medium'] as const, 'large')
  return (
    <div className={cx('sl-stat', `sl-stat-${size}`, props.tone === 'card' && 'sl-card')} style={px ? ({ '--stat-size': `${px}px` } as CSSProperties) : undefined}>
      <div className="sl-stat-value">
        {props.prefix && <span className="sl-stat-prefix">{props.prefix}</span>}
        <span className="sl-num">{nf(shown, d)}</span>
        {props.unit && <span className="sl-stat-unit">{props.unit}</span>}
      </div>
      <div className="sl-stat-label">{props.label}</div>
      {props.note && <div className="sl-stat-note">{props.note}</div>}
    </div>
  )
}

/** Before and after, side by side. With `at`, the after panel appears at that step. */
export function Compare(props: { before: ReactNode; after: ReactNode; beforeLabel?: string; afterLabel?: string; at?: string }) {
  return (
    <div className="sl-compare">
      <div className="sl-compare-side">
        <div className="sl-compare-label">{props.beforeLabel ?? 'Before'}</div>
        <div className="sl-compare-body">{props.before}</div>
      </div>
      <div className="sl-compare-arrow" aria-hidden>
        <svg viewBox="0 0 48 24" width="72" height="36" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="square">
          <path d="M2 12h42M34 3l10 9-10 9" />
        </svg>
      </div>
      <div className="sl-compare-side sl-compare-after">
        {maybeReveal(
          props.at,
          <>
            <div className="sl-compare-label">{props.afterLabel ?? 'After'}</div>
            <div className="sl-compare-body">{props.after}</div>
          </>,
        )}
      </div>
    </div>
  )
}

export type LucideLike = ComponentType<SVGProps<SVGSVGElement> & { size?: number | string; strokeWidth?: number | string }>
/** A Lucide icon. Pass the component itself, so only the icons you use are in the build: `import { Battery } from 'lucide-react'`. */
export function Icon(props: { icon: LucideLike; size?: number; color?: string; label?: string }) {
  const I = props.icon
  return (
    <span className="sl-icon" role={props.label ? 'img' : undefined} aria-label={props.label} aria-hidden={props.label ? undefined : true} style={{ color: props.color }}>
      <I size={props.size ?? 56} strokeWidth={2} />
    </span>
  )
}

export interface TimelineItem { label: string; title: string; text?: ReactNode; at?: string }
/** Events along a line. Each item can appear at a step. */
export function Timeline(props: { items: TimelineItem[] }) {
  return (
    <ol className="sl-timeline" style={{ gridTemplateColumns: `repeat(${props.items.length}, minmax(0, 1fr))` }}>
      {props.items.map((it, i) => {
        const node = (
          <>
            <div className="sl-tl-label sl-num">{it.label}</div>
            <div className="sl-tl-dot" />
            <div className="sl-tl-title">{it.title}</div>
            {it.text && <div className="sl-tl-text">{it.text}</div>}
          </>
        )
        return (
          <li key={i} className="sl-tl-item">
            {it.at ? <Reveal at={it.at} from={{ y: 12 }}>{node}</Reveal> : node}
          </li>
        )
      })}
    </ol>
  )
}

export interface ProcessStep { title: string; text?: ReactNode; icon?: LucideLike; at?: string }
/** Connected steps, left to right, with arrows. */
export function Process(props: { steps: ProcessStep[] }) {
  return (
    <ol className="sl-process" style={{ gridTemplateColumns: `repeat(${props.steps.length}, minmax(0, 1fr))` }}>
      {props.steps.map((s, i) => {
        const card = (
          <div className="sl-card sl-process-step">
            <div className="sl-process-n sl-num">{String(i + 1).padStart(2, '0')}</div>
            {s.icon && <Icon icon={s.icon} size={52} />}
            <div className="sl-process-title">{s.title}</div>
            {s.text && <div className="sl-process-text">{s.text}</div>}
          </div>
        )
        return (
          <li key={i} className="sl-process-item">
            {s.at ? <Reveal at={s.at} from={{ x: -16, y: 0 }}>{card}</Reveal> : card}
            {i < props.steps.length - 1 && (
              <svg className="sl-process-arrow" viewBox="0 0 40 24" width="44" height="28" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="square" aria-hidden>
                <path d="M2 12h34M27 4l9 8-9 8" />
              </svg>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/** The contents of a talk: numbered, with the current part marked and the rest receding. */
export function Agenda(props: { items: { title: string; note?: string }[]; current?: number }) {
  return (
    <ol className="sl-agenda">
      {props.items.map((it, i) => (
        <li key={i} className={cx('sl-agenda-item', props.current !== undefined && props.current !== i && 'sl-agenda-dim')}>
          <span className="sl-agenda-n sl-num">{String(i + 1).padStart(2, '0')}</span>
          <span className="sl-agenda-title">{it.title}</span>
          {it.note && <span className="sl-agenda-note">{it.note}</span>}
        </li>
      ))}
    </ol>
  )
}

/** A divider slide: a big number, a title, a line. Fills the stage with its own tone. Use with `master: false` on the slide. */
export function SectionBreak(props: { number?: number | string; title: string; subtitle?: string; tone?: Tone }) {
  const tone = props.tone ?? 'accent'
  return (
    <section className="sl-slide sl-bleed sl-section" data-tone={tone}>
      {props.number !== undefined && <div className="sl-section-n sl-num">{typeof props.number === 'number' ? String(props.number).padStart(2, '0') : props.number}</div>}
      <div className="sl-section-text">
        <h1 className="sl-title sl-title-display">{props.title}</h1>
        {props.subtitle && <p className="sl-subtitle">{props.subtitle}</p>}
      </div>
    </section>
  )
}

/** The last slide: one line of thanks (or a question), then who and where. Use with `master: false`. */
export function Closing(props: { title?: string; children?: ReactNode; tone?: Tone }) {
  return (
    <section className="sl-slide sl-bleed sl-closing" data-tone={props.tone ?? 'dark'}>
      <h1 className="sl-title sl-title-display">{props.title ?? 'Thank you'}</h1>
      {props.children && <div className="sl-closing-body">{props.children}</div>}
    </section>
  )
}

export { Panel }
export type { Reachable }
