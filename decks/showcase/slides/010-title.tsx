import { buildBatteryPack, defineSlide, Rig, Scene, Slide, SplitText } from 'slidelab'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'
import { FRAMES, NAMES, pack } from '../components/pack.ts'

// The pack, lit in the dark, under the title. The next slide starts from exactly this picture (same frame, same camera), so the model stays where it is.
export default defineSlide({
  title: SCORE.title.title,
  master: { section: SCORE.title.section, tone: SCORE.title.tone },
  transition: 'fade',
  steps: [{ id: 'pack', notes: 'An electric car stores its energy in a battery pack. This talk is about one thing the pack must do all day: stay cool.' }],
  component: () => (
    <Slide tone={SCORE.title.tone} bleed>
      <Thermo slide="title" />
      <Scene frame={FRAMES.assembled}>
        <Rig rig={pack} names={NAMES} object={() => buildBatteryPack()} state={{ pack: 'assembled' }} lighting="dark-rim" />
      </Scene>
      <h1 className="sc-h sc-abs" style={{ left: 226, top: 64, fontSize: 168, width: 1100 }}>
        <SplitText as="span" by="words" effect="rise">Keeping a battery cool</SplitText>
      </h1>
      <p className="sc-p sc-abs" style={{ left: 1360, top: 100, width: 460, color: 'var(--color-muted)', fontWeight: 600 }}>How an electric car’s battery pack handles heat</p>
    </Slide>
  ),
})
