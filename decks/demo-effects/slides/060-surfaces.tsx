import { Contours, defineSlide, Grain, HeatHaze, MeshGradient, SplitText } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)' } as const
const tile = (left: number): React.CSSProperties => ({ position: 'absolute', left, top: 160, width: 520, height: 760, borderRadius: 24, overflow: 'hidden', isolation: 'isolate' })
const caption = { position: 'absolute', left: 32, bottom: 28, margin: 0, fontSize: 'var(--text-small)', fontWeight: 600, letterSpacing: '-0.01em' } as const

export default defineSlide({
  title: 'Surfaces',
  steps: ['surfaces', 'note'],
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
        <p style={{ ...caption, color: 'var(--color-bg)' }}>HeatHaze</p>
      </div>
      <SplitText as="p" at="note" by="words" effect="rise" stagger={0.05} style={{ position: 'absolute', left: 96, top: 962, width: 1700, margin: 0, fontSize: 32, color: 'var(--color-muted)' }}>
        One shared WebGL context draws every surface, at the real resolution of the screen.
      </SplitText>
    </div>
  ),
})
