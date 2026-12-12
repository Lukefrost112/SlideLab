import katex from 'katex'
import { useId } from 'react'
import type { CSSProperties } from 'react'
import { useStep } from '../core/steps.ts'
import { oneOf, pickByStep, useStepIds } from './util.ts'

export interface TermDef {
  /** A theme colour name (accent, accent-2, positive, warning, danger, muted, series-1..6) or any CSS colour. */
  color?: string
  /** Shown under the formula next to a swatch: what this term means. */
  label?: string
}
export interface TexLine { tex: string; at?: string }

export interface TexProps {
  /** LaTeX for one formula. Mark a part with \term{id}{...} to colour it, label it and focus on it. */
  tex?: string
  /** Several lines, aligned on `&`, each appearing at its own step. Use instead of `tex`. */
  lines?: TexLine[]
  display?: boolean
  size?: 'huge' | 'large' | 'body' | number
  /** Colour and label for the \term{id}{...} parts. */
  terms?: Record<string, TermDef>
  /** Per step: which terms stay lit; every other term and the rest of the formula dims. Steps inherit the one before. */
  focus?: Record<string, string[]>
  align?: 'left' | 'center'
}

const SIZES = { huge: 112, large: 76, body: 52 }
const NAMED = new Set(['accent', 'accent-2', 'positive', 'warning', 'danger', 'muted', 'fg'])
const colour = (c: string | undefined, fallback: string) => (c === undefined ? fallback : NAMED.has(c) ? `var(--color-${c})` : /^series-\d$/.test(c) ? `var(--${c})` : c)

/** Wrap each `&`-separated cell of one aligned line, so the whole line can be hidden without breaking alignment. */
export function wrapLine(tex: string, cls: string): string {
  return tex
    .split('&')
    .map((cell) => (cell.trim() === '' ? cell : `\\htmlClass{${cls}}{${cell}}`))
    .join('&')
}

export function texSource(props: Pick<TexProps, 'tex' | 'lines'>): string {
  if (props.lines && props.tex) throw new Error('<Tex> takes either `tex` or `lines`, not both')
  if (props.lines) return `\\begin{aligned}${props.lines.map((l, i) => wrapLine(l.tex, `ln-${i}`)).join('\\\\')}\\end{aligned}`
  if (props.tex === undefined) throw new Error('<Tex> needs `tex` or `lines`')
  return props.tex
}

const MACROS = { '\\term': '\\htmlData{term=#1}{#2}' }
function render(tex: string, display: boolean): string {
  return katex.renderToString(tex, {
    displayMode: display,
    throwOnError: false,
    strict: (code) => (code === 'htmlExtension' ? 'ignore' : 'warn'),
    macros: { ...MACROS },
    trust: (ctx) => ctx.command === '\\htmlData' || ctx.command === '\\htmlClass',
  })
}

/** LaTeX maths by KaTeX. Aligned lines that appear by step, coloured and labelled terms, and a focus that dims the rest. */
export function Tex(props: TexProps) {
  const step = useStep()
  const ids = useStepIds()
  const uid = 'tx' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const display = props.display ?? props.lines !== undefined
  const html = render(texSource(props), display)
  const size = typeof props.size === 'number' ? props.size : SIZES[oneOf('Tex', 'size', props.size as 'huge' | 'large' | 'body' | undefined, ['huge', 'large', 'body'] as const, 'large')]

  const terms = props.terms ?? {}
  const focused = props.focus ? pickByStep(props.focus, ids, step.index) : undefined
  const css: string[] = []
  const dim = 'color-mix(in srgb, var(--color-fg) 26%, var(--color-bg))'
  if (focused) css.push(`.${uid} .katex { color: ${dim}; }`)
  for (const [id, def] of Object.entries(terms)) {
    const lit = !focused || focused.includes(id)
    css.push(`.${uid} [data-term="${id}"] { color: ${lit ? colour(def.color, 'var(--color-accent)') : dim}; }`)
  }
  props.lines?.forEach((l, i) => {
    if (l.at && !step.reached(l.at)) css.push(`.${uid} .ln-${i} { opacity: 0; }`)
  })
  const labelled = Object.entries(terms).filter(([, d]) => d.label)
  const style: CSSProperties = { fontSize: size, textAlign: props.align ?? 'left' }
  return (
    <div className={`sl-tex ${uid}`} style={style}>
      <style>{css.join('\n')}</style>
      <div dangerouslySetInnerHTML={{ __html: html }} />
      {labelled.length > 0 && (
        <ul className="sl-tex-legend">
          {labelled.map(([id, d]) => (
            <li key={id}>
              <i style={{ background: colour(d.color, 'var(--color-accent)'), opacity: focused && !focused.includes(id) ? 0.25 : 1 }} />
              {d.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
