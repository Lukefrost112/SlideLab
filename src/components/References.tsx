import { Fragment } from 'react'
import { citeMark, formatApa, formatIeee, listOrder } from './refs.ts'
import type { RefStyle, Reference } from './refs.ts'

export interface ReferencesOptions {
  style?: RefStyle
  /** Id of the slide that shows the list; clicking a citation goes there. Default "references". */
  slide?: string
}

/**
 * Make the reference list of a deck. Call it once (in a file of the deck) and export what it returns:
 *   export const { Cite, References } = defineReferences([...], { style: 'ieee' })
 * `<Cite id="x" />` writes the mark in the text; `<References />` is the list slide.
 */
export function defineReferences(items: Reference[], opts: ReferencesOptions = {}) {
  const style = opts.style ?? 'apa'
  const ids = new Set<string>()
  for (const r of items) {
    if (ids.has(r.id)) throw new Error(`defineReferences: two references called "${r.id}"`)
    ids.add(r.id)
  }
  const ordered = listOrder(items, style)
  const find = (id: string) => {
    const i = ordered.findIndex((r) => r.id === id)
    if (i < 0) throw new Error(`<Cite id="${id}">: no such reference. Known: ${ordered.map((r) => r.id).join(', ')}`)
    return i
  }

  function Cite(props: { id: string }) {
    const i = find(props.id)
    const go = (e: React.MouseEvent) => {
      e.stopPropagation()
      const deck = location.hash.split('/')[1]
      if (deck) location.hash = `#/${deck}/${opts.slide ?? 'references'}`
    }
    return (
      <span className="sl-cite" onClick={go} data-cite={props.id}>
        {citeMark(ordered[i]!, i, style)}
      </span>
    )
  }

  function References(props: { columns?: 1 | 2; size?: 'body' | 'small' }) {
    const cols = props.columns ?? (ordered.length > 6 ? 2 : 1)
    return (
      <ol className={`sl-refs sl-refs-${style}${props.size === 'small' ? ' sl-refs-small' : ''}`} style={{ columnCount: cols }}>
        {ordered.map((r, i) => (
          <li key={r.id} id={`ref-${r.id}`} className="sl-ref">
            {style === 'ieee' && <span className="sl-ref-n sl-num">[{i + 1}]</span>}
            <span className="sl-ref-text">
              {(style === 'ieee' ? formatIeee(r) : formatApa(r)).map((s, k) => (
                <Fragment key={k}>{s.italic ? <em>{s.text}</em> : s.text}</Fragment>
              ))}
            </span>
          </li>
        ))}
      </ol>
    )
  }

  return { Cite, References }
}
