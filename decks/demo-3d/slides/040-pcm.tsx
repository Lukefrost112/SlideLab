import { buildBatteryPack, defineSlide, Kicker, Rig, Scene, Title, useStep } from 'slidelab'
import { MELT_STEPS, PCM_PACK, pcm } from '../components/pcm.ts'

function Liquid() {
  const step = useStep()
  const id = step.id as keyof typeof MELT_STEPS
  const pct = Math.round((MELT_STEPS[id] ?? 0) * 100)
  return (
    <div style={{ position: 'absolute', left: 'var(--margin)', bottom: 'var(--margin)', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <Kicker>Liquid fraction</Kicker>
      <Title size="heading">{pct} %</Title>
    </div>
  )
}

export default defineSlide({
  title: 'Phase change material',
  steps: ['solid', 'starting', 'melting', 'liquid'],
  pdf: 'all',
  master: false,
  component: () => (
    <>
      <Scene frame={{ left: 0.3, right: 0.05 }}>
        <Rig rig={pcm} object={() => buildBatteryPack(PCM_PACK)} state={{ solid: 'solid', starting: 'starting', melting: 'melting', liquid: 'liquid' }} />
      </Scene>
      <div style={{ position: 'absolute', left: 'var(--margin)', top: 'var(--margin)', width: 520, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Kicker>Phase change material</Kicker>
        <Title size="heading">Wax between the cells melts from the inside out</Title>
      </div>
      <Liquid />
    </>
  ),
})
