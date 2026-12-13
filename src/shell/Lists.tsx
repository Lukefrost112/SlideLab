import { decks, findDeck } from '../core/registry.ts'
import { useEffect, useState } from 'react'
import { prefersReducedMotion, systemAsksForLess, toggleMotion } from '../core/motion.ts'
import { MasterLayer } from '../components/Master.tsx'
import { Stage } from './Stage.tsx'
import { resumePoint } from './router.ts'
import { SlideHost } from './SlideHost.tsx'

export function DeckList() {
  // Demo decks are hidden beside real ones. Where there is nothing else (the demo website), they are what people came for.
  const visible = decks.filter((d) => !d.def.hidden)
  const shown = visible.length > 0 ? visible : decks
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
const PAGE_PADDING = 32

/** Thumbnails are 384 px wide, or as wide as the phone allows. */
function useThumbScale(): number {
  const fit = () => Math.min(THUMB, (innerWidth - PAGE_PADDING) / 1920)
  const [scale, setScale] = useState(fit)
  useEffect(() => {
    const on = () => setScale(fit())
    addEventListener('resize', on)
    return () => removeEventListener('resize', on)
  }, [])
  return scale
}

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

/** After a crash or a closed window: one link back to where the deck was left. */
function Resume(props: { deck: string }) {
  const at = resumePoint(props.deck)
  const deck = findDeck(props.deck)
  const i = deck && at ? deck.slides.findIndex((s) => s.id === at.slide) : -1
  if (!deck || !at || i < 0 || !deck.slides[i]!.steps.some((s) => s.id === at.step)) return null
  if (i === 0 && deck.slides[0]!.steps[0]!.id === at.step) return null
  return (
    <p>
      <a data-resume href={`#/${deck.id}/${at.slide}/${at.step}`}>Continue where you left off: slide {i + 1}, {deck.slides[i]!.title}{deck.slides[i]!.steps.length > 1 ? ` (${at.step})` : ''}</a>
    </p>
  )
}

export function Overview(props: { deck: string }) {
  const thumb = useThumbScale()
  const deck = findDeck(props.deck)
  if (!deck) return <p className="message">No deck "{props.deck}".</p>
  return (
    <main className="page">
      <p>
        <a href="#/">All decks</a>
      </p>
      <h1>{deck.def.title}</h1>
      <MotionNote />
      <Resume deck={deck.id} />
      {deck.error && <p className="problem-note">{deck.file}: {deck.error}</p>}
      <ul className="grid">
        {deck.slides.map((s, i) => (
          <li key={s.id}>
            <a href={`#/${deck.id}/${s.id}/${s.steps[0]!.id}`}>
              <div className="thumb" style={{ width: 1920 * thumb, height: 1080 * thumb }}>
                <Stage deck={deck.id} scale={thumb}>
                  <SlideHost slide={s} stepIndex={s.steps.length - 1} epoch={0} preview />
                  <MasterLayer deck={deck.id} slide={s.id} />
                </Stage>
              </div>
              <span>
                {s.hidden ? 'Hidden' : `${deck.slides.slice(0, i + 1).filter((x) => !x.hidden).length}`}. {s.title}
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
