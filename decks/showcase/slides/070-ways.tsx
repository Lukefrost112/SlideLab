import { defineSlide, Slide, useStepValue, useMotion } from 'slidelab'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'
import { rampGradient } from '../components/ramp.ts'
import { yOfTemp } from '../components/scale.ts'
import { WindowFrame } from '../components/Strip.tsx'
import { Sample } from '../components/Sample.tsx'

// Peak cell temperature in a hard test. Sample data. The bars use the thermometer's own scale and colours:
// each bar is a slice of the thermometer, from 0 degrees up to its peak.
const WAYS = [
  { id: 'air', name: 'Air', peak: 48, line: 'Cheap and simple. The weakest for a hard charge.' },
  { id: 'liquid', name: 'Liquid', peak: 34, line: 'The strongest. Needs pumps and pipes.' },
  { id: 'pcm', name: 'Phase change', peak: 38, line: 'Soaks up spikes. No moving parts.' },
] as const

const BASE = yOfTemp(0)
const COL = 540
const LEFT = 232

export default defineSlide({
  title: SCORE.ways.title,
  master: { section: SCORE.ways.section, tone: SCORE.ways.tone },
  transition: 'fade',
  steps: [
    { id: 'air', notes: 'Air is the simplest: fans blow over the cells. It is cheap, but in a hard test it lets the pack run hottest, above the window.' },
    { id: 'liquid', notes: 'Liquid in a plate under the cells carries far more heat. It keeps the pack well inside the window, at the cost of pumps, pipes and weight.' },
    { id: 'pcm', notes: 'A phase change material, like wax, melts as it warms and soaks up heat without getting hotter. No moving parts, and it smooths out spikes.' },
  ],
  component: () => {
    const k = useMotion(useStepValue({ air: { air: 1, liquid: 0, pcm: 0 }, liquid: { air: 1, liquid: 1, pcm: 0 }, pcm: { air: 1, liquid: 1, pcm: 1 } }, { duration: 0.9, ease: 'power3.out' }))
    return (
      <Slide tone={SCORE.ways.tone} bleed>
        <Thermo slide="ways" />
        <WindowFrame left={LEFT - 12} top={yOfTemp(40)} width={1816 - LEFT + 12} height={yOfTemp(20) - yOfTemp(40)} thick={4} />
        <h1 className="sc-h sc-abs" style={{ left: LEFT, top: 96, fontSize: 124, whiteSpace: 'nowrap' }}>Three ways to cool</h1>
        <p className="sc-label sc-abs" style={{ right: 104, top: yOfTemp(40) + 18, textAlign: 'right', fontSize: 30 }}>Comfort window<br />20 to 40 °C</p>
        <div className="sc-abs" style={{ left: LEFT - 12, width: 1816 - LEFT + 12, top: BASE, height: 4, background: 'var(--color-fg)' }} />
        {WAYS.map((w, i) => {
          const on = k[w.id]
          const top = yOfTemp(w.peak)
          const h = (BASE - top) * on
          const x = LEFT + i * COL
          return (
            <div key={w.id}>
              <div className="sc-abs" style={{ left: x, top: BASE - h, width: 176, height: h, background: rampGradient(0, w.peak, 'to top'), backgroundSize: `100% ${BASE - top}px`, backgroundPosition: 'bottom' }} />
              <p className="sc-h sc-abs sc-num" style={{ left: x + 12, top: top + 14, fontSize: 84, color: '#14171a', opacity: on > 0.9 ? 1 : 0 }}>{w.peak}°</p>
              <div className="sc-abs" style={{ left: x, top: BASE + 30, width: COL - 60, opacity: on }}>
                <h2 className="sc-h" style={{ fontSize: 68 }}>{w.name}</h2>
                <p className="sc-small" style={{ marginTop: 10, color: 'var(--color-fg)' }}>{w.line}</p>
              </div>
            </div>
          )
        })}
        <Sample>Same cell, same hard charge. Peak temperature. Sample data</Sample>
      </Slide>
    )
  },
})
