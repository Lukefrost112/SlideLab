import { defineSlide, Slide, Morph, LinkCard } from 'slidelab'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'

export default defineSlide({
  title: SCORE.closing.title,
  master: { section: SCORE.closing.section, tone: SCORE.closing.tone },
  transition: 'morph',
  steps: [{ id: 'end', notes: 'Keep the cells cool, and keep them even. Slides and the sample data are at the address on the screen.' }],
  component: () => (
    <Slide tone={SCORE.closing.tone} bleed>
      <Thermo slide="closing" />
      <Morph as="h1" id="takeaway" className="sc-h" style={{ position: 'absolute', left: 226, top: 96, fontSize: 280, width: 1500, lineHeight: 0.98 }}>
        Keep it<br />cool.
      </Morph>
      <div className="sc-abs" style={{ left: 232, top: 676, width: 1584 }}>
        <LinkCard title="Slides and sample data" href="https://example.org/keeping-a-battery-cool" description="Every number marked as sample data is explained there." />
      </div>
    </Slide>
  ),
})
