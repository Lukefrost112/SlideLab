import { highlight } from 'sugar-high'
import type { LanguageName } from 'sugar-high'
import { useStep } from '../core/steps.ts'
import { cx, pickByStep, useStepIds } from './util.ts'

export interface CodeProps {
  code: string
  lang?: LanguageName
  /** Lines (1-based) that stay lit at a step; all other lines recede. Steps inherit the one before. */
  lines?: Record<string, number[]>
  numbers?: boolean
  size?: 'body' | 'small'
  /** A file name or command shown above the code. */
  title?: string
}

/** Highlighted code. Lines can be lit by step. */
export function Code(props: CodeProps) {
  const step = useStep()
  const ids = useStepIds()
  const lit = props.lines ? pickByStep(props.lines, ids, step.index) : undefined
  const lines = props.code.replace(/\n$/, '').split('\n')
  return (
    <div className={cx('sl-code', props.size === 'small' && 'sl-code-small')}>
      {props.title && <div className="sl-code-title">{props.title}</div>}
      <pre>
        {lines.map((line, i) => (
          <div key={i} className={cx('sl-code-line', lit && (lit.includes(i + 1) ? 'lit' : 'dim'))}>
            {props.numbers && <span className="sl-code-n sl-num">{i + 1}</span>}
            <code dangerouslySetInnerHTML={{ __html: highlight(line === '' ? ' ' : line, { lang: props.lang ?? 'typescript' }) }} />
          </div>
        ))}
      </pre>
    </div>
  )
}
