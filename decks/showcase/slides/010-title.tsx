import { defineSlide, Slide, SplitText } from 'slidelab'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'
import { PackStage } from '../components/PackStage.tsx'

// 3D slide 1 of 4 (1, 4, 5, 6). The pack stays in the same place on all four; only its state changes.
export default defineSlide({
  title: SCORE.title.title,
  master: { section: SCORE.title.section, tone: SCORE.title.tone },
  transition: 'none',
  steps: [{ id: 'pack', notes: 'An electric car stores its energy in a battery pack. This talk is about one thing the pack must do all day: stay cool.' }],
  component: () => (
    <Slide tone={SCORE.title.tone} bleed>
      <Thermo slide="title" />
      {/* 3D: the pack, lit in the dark, state "assembled", filling the right two thirds */}
      <PackStage left={720} top={64} width={1136} height={952} states={{ pack: 'assembled' }} note="Lit in the dark, slowly turning" />
      <p className="sc-p sc-abs" style={{ left: 232, top: 112, width: 520, color: 'var(--color-muted)', fontWeight: 600 }}>How an electric car’s battery pack handles heat</p>
      <h1 className="sc-h sc-abs" style={{ left: 226, top: 420, fontSize: 196, width: 1100 }}>
        <SplitText as="span" by="words" effect="rise">Keeping a battery cool</SplitText>
      </h1>
    </Slide>
  ),
})
