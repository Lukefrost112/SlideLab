import { defineSlide, SAMPLE_SYSTEM, ThermalSystem, useStep } from 'slidelab'
import { TitledArea } from '../components/TitledArea.tsx'

const MODES = Object.fromEntries(SAMPLE_SYSTEM.modes.map((m) => [m.id, m.id]))

// The caption is the mode's own label, so the words and the picture cannot disagree.
function Caption() {
  const step = useStep()
  const m = SAMPLE_SYSTEM.modes.find((x) => x.id === step.id)
  return <div style={{ minHeight: 44 }}>{m?.label}</div>
}

export default defineSlide({
  title: 'Thermal system',
  steps: SAMPLE_SYSTEM.modes.map((m) => m.id),
  master: { section: 'Vehicle' },
  notes: 'One valve in the middle joins the circuits that the situation needs. Coloured loops are joined and flowing, grey ones are idle. In every loop the heat that goes in equals the heat that comes out; the numbers are sample values.',
  component: () => (
    <TitledArea title="One valve decides which circuits are joined" note="Invented values, in kW">
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: 'none', paddingLeft: 48, color: 'var(--color-accent)', fontFamily: 'var(--font-sans)', fontSize: 34, fontWeight: 600 }}><Caption /></div>
        <div style={{ position: 'relative', flex: 1, minHeight: 0 }}><ThermalSystem mode={MODES} /></div>
      </div>
    </TitledArea>
  ),
})
