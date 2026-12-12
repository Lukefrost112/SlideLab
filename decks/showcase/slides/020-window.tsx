import { defineSlide, Slide, Reveal, useStep } from 'slidelab'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'

export default defineSlide({
  title: SCORE.window.title,
  master: { section: SCORE.window.section, tone: SCORE.window.tone },
  steps: ['window', 'cold', 'hot'],
  component: () => (
    <Slide tone={SCORE.window.tone} bleed>
      <Thermo slide="window" />
      <h1 className="sc-h sc-abs" style={{ left: 216, top: 120, fontSize: 200 }}>20 to 40 °C</h1>
    </Slide>
  ),
})
