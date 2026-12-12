import { decks, findDeck } from '../core/registry.ts'
import { useState } from 'react'
import { prefersReducedMotion, systemAsksForLess, toggleMotion } from '../core/motion.ts'
import { MasterLayer } from '../components/Master.tsx'
import { Stage } from './Stage.tsx'
import { SlideHost } from './SlideHost.tsx'

export function DeckList() {
  const shown = decks.filter((d) => !d.def.hidden)
  return (
    <main className="page">
      <h1>SlideLab</h1>
      {shown.length === 0 && <p>No decks yet. Create one in decks/&lt;name&gt;/deck.ts.</p>}
      <ul className="cards">
        {shown.map((d) => (
          <li key={d.id}>
            <a href={`#/${d.id}`}>
              <strong>{d.def.title}</strong>
              <span>{d.slides.length} slides</span>
              {(d.error || d.slides.some((s) => s.error)) && <span className="problem-note">{d.error ? `${d.file}: ${d.error}` : `${d.slides.filter((s) => s.error).length} slide(s) cannot be shown`}</span>}
            </a>
          </li>
        ))}
      </ul>
    </main>
  )
}

const THUMB = 0.2

/** Only for people whose system asks for less motion (or who chose it here): say what this deck will do, and let them change it. */
function MotionNote() {
  const [reduced, setReduced] = useState(prefersReducedMotion)
  if (!reduced && !systemAsksForLess()) return null
  return (
    <p>
      {reduced ? 'Less motion is on: moves become short fades.' : 'Your system asks for less motion; this deck shows full motion.'}{' '}
      <button type="button" onClick={() => setReduced(toggleMotion() === 'reduced')}>{reduced ? 'Show full motion' : 'Show less motion'}</button>
    </p>
  )
}

export function Overview(props: { deck: string }) {
  const deck = findDeck(props.deck)
  if (!deck) return <p className="message">No deck "{props.deck}".</p>
  return (
    <main className="page">
      <p>
        <a href="#/">All decks</a>
      </p>
      <h1>{deck.def.title}</h1>
      <MotionNote />
      {deck.error && <p className="problem-note">{deck.file}: {deck.error}</p>}
      <ul className="grid">
        {deck.slides.map((s, i) => (
          <li key={s.id}>
            <a href={`#/${deck.id}/${s.id}/${s.steps[0]!.id}`}>
              <div className="thumb" style={{ width: 1920 * THUMB, height: 1080 * THUMB }}>
                <Stage deck={deck.id} scale={THUMB}>
                  <SlideHost slide={s} stepIndex={s.steps.length - 1} epoch={0} preview />
                  <MasterLayer deck={deck.id} slide={s.id} />
                </Stage>
              </div>
              <span>
                {i + 1}. {s.title}
                {s.steps.length > 1 && ` (${s.steps.length} steps)`}
              </span>
              {s.error && <span className="problem-note">{s.file}: {s.error}</span>}
            </a>
          </li>
        ))}
      </ul>
    </main>
  )
}
