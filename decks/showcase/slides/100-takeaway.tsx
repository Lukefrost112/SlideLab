import { defineSlide, Slide, Morph, random, useStepValue, useMotion } from 'slidelab'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'
import { tempColor } from '../components/ramp.ts'
import { Sample } from '../components/Sample.tsx'

// A pack seen by a thermal camera: 3 rows of 15 cells. Uneven: a hot patch, 28 to 48 degrees. Even: all within 5 degrees.
const COLS = 15
const ROWS = 3
const rnd = random('takeaway')
const CELLS = Array.from({ length: COLS * ROWS }, (_, i) => {
  const c = i % COLS
  const r = Math.floor(i / COLS)
  const d = Math.hypot((c - 9) / 4.5, (r - 0.8) / 1.6)
  const uneven = 22 + 31 * Math.exp(-d * d) + rnd() * 4
  const even = 34 + rnd() * 3.6 + 0.4 * Math.exp(-d * d)
  return { uneven, even }
})
const spread = (key: 'uneven' | 'even') => Math.max(...CELLS.map((c) => c[key])) - Math.min(...CELLS.map((c) => c[key]))

export default defineSlide({
  title: SCORE.takeaway.title,
  master: { section: SCORE.takeaway.section, tone: SCORE.takeaway.tone },
  transition: 'fade',
  steps: [
    { id: 'uneven', notes: 'Here is a pack seen by a heat camera. One patch runs far hotter than the rest. The weakest, hottest cells wear out first, and they set the life of the whole pack.' },
    { id: 'even', notes: 'Cooling that spreads the heat evenly keeps every cell within a few degrees of the others. Cool is good, but even is better. That is the one idea to take home.' },
  ],
  component: () => {
    const k = useMotion(useStepValue({ uneven: 0, even: 1 }, { duration: 1.6, ease: 'power2.inOut' }))
    const gap = spread('uneven') + (spread('even') - spread('uneven')) * k
    return (
      <Slide tone={SCORE.takeaway.tone} bleed>
        <Thermo slide="takeaway" />
        <Morph as="h1" id="takeaway" className="sc-h" style={{ position: 'absolute', left: 232, top: 96, fontSize: 150, width: 1500 }}>
          Cool is good.<br />Even is better.
        </Morph>
        <p className="sc-h sc-abs sc-num" style={{ left: 226, top: 428, fontSize: 190 }}>{Math.round(gap)}° apart</p>
        <p className="sc-p sc-abs" style={{ left: 1160, top: 450, width: 656, fontWeight: 600 }}>The hottest cell against the coldest cell. Keep the difference small.</p>
        <div className="sc-abs" style={{ left: 232, top: 640, width: 1584, height: 312, background: 'var(--ink)', display: 'grid', placeItems: 'center' }}>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${COLS}, 98px)`, gap: 6 }}>
            {CELLS.map((c, i) => (
              <i key={i} style={{ display: 'block', width: 98, height: 98, background: tempColor(c.uneven + (c.even - c.uneven) * k) }} />
            ))}
          </div>
        </div>
        <Sample>Sample data. Target rounded</Sample>
      </Slide>
    )
  },
})
