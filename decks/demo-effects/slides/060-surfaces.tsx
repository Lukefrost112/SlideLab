import { Contours, defineSlide, Grain, HeatHaze, MeshGradient } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)' } as const
const tile = (left: number): React.CSSProperties => ({ position: 'absolute', left, top: 170, width: 520, height: 760, borderRadius: 24, overflow: 'hidden', isolation: 'isolate' })
const caption = { position: 'absolute', left: 32, bottom: 28, margin: 0, fontSize: 'var(--text-small)', fontWeight: 600, letterSpacing: '-0.01em' } as const

export default defineSlide({
  title: 'Surfaces',
  steps: ['mesh', 'rest'],
  transition: 'iris',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <p style={label}>03 / SURFACES</p>
      <div style={tile(96)}>
        <MeshGradient />
        <Grain amount={0.09} />
        <p style={caption}>MeshGradient + Grain</p>
      </div>
      <div style={{ ...tile(668), background: 'var(--color-bg)', boxShadow: '0 0 0 1px rgba(255,255,255,0.08) inset' }}>
        <Contours />
        <p style={caption}>Contours</p>
      </div>
      <div style={tile(1240)}>
        <HeatHaze />
        <Grain amount={0.07} />
        <p style={caption}>HeatHaze</p>
      </div>
    </div>
  ),
})
