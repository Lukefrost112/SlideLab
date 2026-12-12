import type { ReactNode } from 'react'
import { FitBox } from '../chart/FitBox.tsx'
import { clamp01 } from '../chart/scales.ts'
import { useReached } from '../util.ts'
import { pickSize } from './keyidea.ts'
import { useInks } from './useInk.tsx'

export interface QuestionProps {
  /** The question, one or two sentences. */
  question: string
  /** Two to five answers. */
  options: string[]
  /** Index of the right answer (0 is the first). */
  answer: number
  /** Step at which the options appear and the question moves up. Before it the question stands alone, at full size. */
  optionsAt: string
  /** Step at which the answer is shown: the right option fills, the others go quiet. */
  answerAt: string
  /** What to say about it, shown with the answer. */
  explain?: ReactNode
  width?: number
  height?: number
}

const LETTERS = ['A', 'B', 'C', 'D', 'E']
const QH = 250
const EXPLAIN_H = 120

export function Question(props: QuestionProps) {
  if (props.options.length < 2 || props.options.length > 5) throw new Error(`<Question> takes 2 to 5 options, got ${props.options.length}`)
  if (!Number.isInteger(props.answer) || props.answer < 0 || props.answer >= props.options.length) throw new Error(`<Question> answer is ${props.answer}; it is the index of the right option, 0 to ${props.options.length - 1}`)
  if (props.question.trim() === '') throw new Error('<Question> needs a question')
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Body {...props} width={w} height={h} />}</FitBox>
}

function Body(props: QuestionProps & { width: number; height: number }) {
  const { width: W, height: H, options } = props
  const p1 = clamp01(useReached(props.optionsAt, 0, 1, { duration: 0.8, ease: 'power3.inOut' }))
  const p2 = clamp01(useReached(props.answerAt, 0, 1, { duration: 0.6 }))
  const { probe, ink } = useInks(['var(--color-accent)'])
  const chars = props.question.length
  const big = pickSize(chars, W, H * 0.8)
  const small = Math.min(big, pickSize(chars, W, QH - 20))
  const size = big + (small - big) * p1
  const boxH = H + (QH - H) * p1
  const explainH = props.explain ? EXPLAIN_H : 0
  const cols = options.length <= 3 ? options.length : 2
  const rows = Math.ceil(options.length / cols)
  const top = QH + 28
  const gridH = H - top - explainH
  const cellH = Math.min(200, (gridH - (rows - 1) * 20) / rows)
  const gap = 20
  const cellW = (W - (cols - 1) * gap) / cols
  return (
    <div className="sl-qs" style={{ width: W, height: H }}>
      {probe}
      <div className="sl-qs-q" style={{ height: boxH, fontSize: size }}>{props.question}</div>
      {options.map((o, i) => {
        const right = i === props.answer
        const fillP = right ? p2 : 0
        const quiet = right ? 0 : p2
        const c = i % cols, r = Math.floor(i / cols)
        return (
          <div key={i} className="sl-qs-opt" style={{ left: c * (cellW + gap), top: top + r * (cellH + gap), width: cellW, height: cellH, opacity: p1, transform: `translateY(${(1 - p1) * 30}px)`, borderColor: right && p2 > 0.5 ? 'var(--color-accent)' : undefined }}>
            <div className="sl-qs-fill" style={{ opacity: fillP }} />
            <span className="sl-qs-letter" style={{ color: right && p2 > 0.5 ? ink[0] : quiet > 0.5 ? 'var(--color-muted)' : 'var(--color-fg)' }}>{LETTERS[i]}</span>
            <span className="sl-qs-text" style={{ color: right && p2 > 0.5 ? ink[0] : quiet > 0.5 ? 'var(--color-muted)' : 'var(--color-fg)', fontWeight: right && p2 > 0.5 ? 800 : 500 }}>{o}</span>
          </div>
        )
      })}
      {props.explain && <div className="sl-qs-explain" style={{ top: H - explainH + 28, opacity: p2, transform: `translateY(${(1 - p2) * 16}px)` }}>{props.explain}</div>}
    </div>
  )
}
