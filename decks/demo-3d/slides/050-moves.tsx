import { buildBatteryPack, defineSlide, Kicker, Rig, Scene, Title, titleDelay, useMotion, useStep, useStepValue } from 'slidelab'
import { moves } from '../components/moves.ts'

function Heading(p: { at: string; until?: string; kicker: string; title: string }) {
  const step = useStep()
  const on = step.reached(p.at) && !(p.until && step.reached(p.until)) ? 1 : 0
  const shown = useMotion(useStepValue({ [step.id]: on }, { duration: on ? 0.6 : 0.16, get delay() { return on ? titleDelay() : 0 } }))
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: '100%', display: 'flex', flexDirection: 'column', gap: 20, opacity: shown, transform: `translateY(${12 * (1 - shown)}px)`, visibility: shown === 0 ? 'hidden' : undefined }}>
      <Kicker>{p.kicker}</Kicker>
      <Title size="heading">{p.title}</Title>
    </div>
  )
}

export default defineSlide({
  title: 'Camera moves',
  steps: ['hero', 'below', 'over', 'dive'],
  pdf: 'all',
  master: false,
  component: () => (
    <>
      <Scene frame={{ left: 0.3, right: 0.04 }}>
        <Rig rig={moves} object={() => buildBatteryPack()} state={{ hero: 'hero', below: 'below', over: 'over', dive: 'dive' }} />
      </Scene>
      <div style={{ position: 'absolute', left: 'var(--margin)', top: 'var(--margin)', width: 520 }}>
        <Heading at="hero" until="below" kicker="Orbit from below" title="Round and under the pack" />
        <Heading at="below" until="over" kicker="Lift over" title="Up and over the pack" />
        <Heading at="over" until="dive" kicker="From above" title="Straight down on the lid" />
        <Heading at="dive" kicker="Dive in" title="Down onto the section" />
      </div>
    </>
  ),
})
