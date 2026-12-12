import type { CSSProperties, ReactNode } from 'react'
import type { MasterProps, ThemeName, Tone } from '../core/types.ts'
import { THEME_MASTERS } from './masters.tsx'
import { cx, oneOf } from './util.ts'

const TONES = ['light', 'dark', 'accent'] as const
const space = (n: number | string | undefined, fallback: string) =>
  n === undefined ? fallback : typeof n === 'number' ? `var(--space-${n}, ${n}px)` : n

export interface SlideProps {
  /** Re-map the colour roles for the whole slide and paint its background. */
  tone?: Tone
  /** No margins: the content may reach the edges (full-bleed images, big colour fields). */
  bleed?: boolean
  /** Where the content sits vertically. Default start. */
  align?: 'start' | 'center' | 'end' | 'between'
  gap?: number | string
  children: ReactNode
}

/** The slide's content area, inside the theme's margins and clear of the master's header and footer. */
export function Slide(props: SlideProps) {
  const tone = props.tone === undefined ? undefined : oneOf('Slide', 'tone', props.tone, TONES, 'light')
  const justify = { start: 'flex-start', center: 'center', end: 'flex-end', between: 'space-between' }[oneOf('Slide', 'align', props.align, ['start', 'center', 'end', 'between'] as const, 'start')]
  return (
    <section className={cx('sl-slide', props.bleed && 'sl-bleed')} data-tone={tone} style={{ justifyContent: justify, gap: space(props.gap, 'var(--space-3)') }}>
      {props.children}
    </section>
  )
}

/** A block with its own tone: a dark panel on a light slide, an accent band, and so on. */
export function Panel(props: { tone: Tone; pad?: number | string; radius?: boolean; className?: string; style?: CSSProperties; children: ReactNode }) {
  const tone = oneOf('Panel', 'tone', props.tone, TONES, 'light')
  return (
    <div
      className={cx('sl-panel', props.className)}
      data-tone={tone}
      style={{ padding: space(props.pad, 'var(--space-4)'), borderRadius: props.radius === false ? 0 : 'var(--radius-lg)', ...props.style }}
    >
      {props.children}
    </div>
  )
}

export interface StackProps {
  direction?: 'column' | 'row'
  gap?: number | string
  align?: 'start' | 'center' | 'end' | 'stretch'
  justify?: 'start' | 'center' | 'end' | 'between'
  grow?: boolean
  wrap?: boolean
  style?: CSSProperties
  children: ReactNode
}
const ALIGN = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch', between: 'space-between' }

/** Children in a line. `gap` is 0-6 (theme spacing steps) or any CSS length. */
export function Stack(props: StackProps) {
  const a = oneOf('Stack', 'align', props.align, ['start', 'center', 'end', 'stretch'] as const, 'stretch')
  const j = oneOf('Stack', 'justify', props.justify, ['start', 'center', 'end', 'between'] as const, 'start')
  return (
    <div
      className="sl-stack"
      style={{
        flexDirection: oneOf('Stack', 'direction', props.direction, ['column', 'row'] as const, 'column'),
        gap: space(props.gap, 'var(--space-3)'),
        alignItems: ALIGN[a],
        justifyContent: ALIGN[j],
        flexWrap: props.wrap ? 'wrap' : undefined,
        flex: props.grow ? 1 : undefined,
        ...props.style,
      }}
    >
      {props.children}
    </div>
  )
}

export interface ColumnsProps {
  /** Number of equal columns, or a ratio like "2:1", or any CSS grid-template-columns. Default 2. */
  cols?: number | string
  gap?: number | string
  align?: 'start' | 'center' | 'end' | 'stretch'
  grow?: boolean
  style?: CSSProperties
  children: ReactNode
}
function template(cols: number | string): string {
  if (typeof cols === 'number') return `repeat(${cols}, minmax(0, 1fr))`
  if (/^\d+(\.\d+)?(:\d+(\.\d+)?)+$/.test(cols)) return cols.split(':').map((n) => `minmax(0, ${n}fr)`).join(' ')
  return cols
}
/** Side-by-side columns. */
export function Columns(props: ColumnsProps) {
  return (
    <div
      className="sl-columns"
      style={{
        gridTemplateColumns: template(props.cols ?? 2),
        columnGap: space(props.gap, 'var(--space-5)'),
        alignItems: ALIGN[oneOf('Columns', 'align', props.align, ['start', 'center', 'end', 'stretch'] as const, 'start')],
        flex: props.grow ? 1 : undefined,
        minHeight: props.grow ? 0 : undefined,
        gridTemplateRows: props.grow ? 'minmax(0, 1fr)' : undefined,
        ...props.style,
      }}
    >
      {props.children}
    </div>
  )
}

/** Equal cells in rows. */
export function Grid(props: { cols?: number | string; rows?: number | string; gap?: number | string; align?: ColumnsProps['align']; grow?: boolean; style?: CSSProperties; children: ReactNode }) {
  return (
    <div
      className="sl-grid"
      style={{
        gridTemplateColumns: template(props.cols ?? 3),
        gridTemplateRows: props.rows === undefined ? undefined : template(props.rows),
        gap: space(props.gap, 'var(--space-3)'),
        minHeight: props.grow ? 0 : undefined,
        alignItems: ALIGN[oneOf('Grid', 'align', props.align, ['start', 'center', 'end', 'stretch'] as const, 'stretch')],
        flex: props.grow ? 1 : undefined,
        ...props.style,
      }}
    >
      {props.children}
    </div>
  )
}

/** Empty room. A number is a theme spacing step (0-6) or pixels; no size makes it fill what is left. */
export function Spacer(props: { size?: number | string }) {
  if (props.size === undefined) return <div style={{ flex: 1 }} aria-hidden />
  const v = space(props.size, '0')
  return <div style={{ height: v, width: v, flex: 'none' }} aria-hidden />
}

/** The usual slide: a title and a content area, inside the safe margin. */
export function Frame(props: { title: string; kicker?: string; tone?: Tone; children: ReactNode }) {
  return (
    <Slide tone={props.tone}>
      <header className="sl-frame-head">
        {props.kicker && <div className="sl-kicker">{props.kicker}</div>}
        <h1 className="sl-title">{props.title}</h1>
      </header>
      <div className="sl-frame-body">{props.children}</div>
    </Slide>
  )
}

/**
 * Draws its children in another theme (and, with `master`, that theme's header and footer) inside the current slide.
 * For specimen pages that compare themes; a real deck has one theme.
 */
export function ThemeScope(props: { theme: ThemeName; master?: Omit<MasterProps, 'deck' | 'deckTitle'> & { deckTitle?: string }; children: ReactNode }) {
  const Master = THEME_MASTERS[props.theme]
  return (
    <div className="stage" data-theme={props.theme} style={{ position: 'absolute', inset: 0, width: 'auto', height: 'auto', transform: 'none' }}>
      {props.children}
      {props.master && (
        <div className="sl-master" style={{ position: 'absolute', inset: 0 }}>
          <Master deck="specimen" deckTitle={props.master.deckTitle ?? 'Specimen'} {...props.master} />
        </div>
      )}
    </div>
  )
}
