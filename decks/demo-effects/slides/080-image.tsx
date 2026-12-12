import { defineSlide, ImageFx } from 'slidelab'
import day from '../assets/ridge-day.svg'
import dusk from '../assets/ridge-dusk.svg'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)', zIndex: 2 } as const
const tile = (left: number): React.CSSProperties => ({ position: 'absolute', left, top: 170, width: 520, height: 760, borderRadius: 24, overflow: 'hidden', isolation: 'isolate' })

export default defineSlide({
  title: 'Image effects',
  steps: ['plain', 'effects'],
  transition: 'shader:halftone',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <p style={label}>05 / IMAGES</p>
      <div style={tile(96)}>
        <ImageFx src={day} to={dusk} effect="displace" at="effects" duration={1.8} label="A ridge at midday melting into dusk" />
      </div>
      <div style={tile(668)}>
        <ImageFx src={day} effect="duotone" at="effects" duration={1.2} colors={['var(--color-bg)', 'var(--color-accent)']} label="The same ridge printed in two colours" />
      </div>
      <div style={tile(1240)}>
        <ImageFx src={day} to={dusk} effect="ripple" at="effects" duration={2} label="Rings spreading across the ridge to reveal dusk" />
      </div>
    </div>
  ),
})
