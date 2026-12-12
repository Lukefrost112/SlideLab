import { useEffect, useRef, useState } from 'react'
import { findDeck } from '../../core/registry.ts'
import { navigate } from '../router.ts'
import { findSlides } from './timer.ts'

/** Go to a slide by its number or by words from its title. Enter takes the first match; the list can be clicked too. */
export function JumpBox(props: { deck: string; autoFocus?: boolean; onDone?: () => void; inputRef?: React.RefObject<HTMLInputElement | null> }) {
  const [q, setQ] = useState('')
  const own = useRef<HTMLInputElement>(null)
  const ref = props.inputRef ?? own
  const deck = findDeck(props.deck)
  useEffect(() => {
    if (props.autoFocus) ref.current?.focus()
  }, [props.autoFocus, ref])
  if (!deck) return null
  const hits = findSlides(deck.slides, q).slice(0, 8)
  const go = (i: number) => {
    const s = deck.slides[i]
    if (!s) return
    navigate({ kind: 'slide', deck: deck.id, slide: s.id, step: s.steps[0]!.id })
    setQ('')
    props.onDone?.()
  }
  return (
    <div className="pt-jump">
      <input
        ref={ref}
        className="pt-jump-input"
        value={q}
        placeholder={`Go to slide: 1 to ${deck.slides.length}, or a title`}
        aria-label="Go to slide"
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter' && hits[0] !== undefined) go(hits[0])
          else if (e.key === 'Escape') {
            setQ('')
            props.onDone?.()
            ;(e.target as HTMLElement).blur()
          }
        }}
      />
      {hits.length > 0 && (
        <ul className="pt-jump-list">
          {hits.map((i, n) => (
            <li key={i}>
              <button type="button" data-first={n === 0} onClick={() => go(i)}>
                <span className="pt-mono">{i + 1}</span> {deck.slides[i]!.title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
