import { defineSlide, Morph, Stagger } from 'slidelab'

const row = { background: 'var(--color-surface)', borderRadius: 20, padding: '28px 36px', display: 'flex', alignItems: 'baseline', gap: 28 } as const
const n = { fontFamily: 'var(--font-mono)', fontSize: 28, color: 'var(--color-accent)' } as const

export default defineSlide({
  title: 'Morph across slides',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Morph id="title" as="h2" style={{ position: 'absolute', left: 96, top: 84, width: 1200, margin: 0, fontSize: 72, lineHeight: 1.05, fontWeight: 800, letterSpacing: '-0.04em' }}>
        Slides that move with intent.
      </Morph>
      <Morph id="orb" style={{ position: 'absolute', left: 96, top: 250, width: 760, height: 700, borderRadius: 44, background: 'var(--color-accent)' }} />
      <Morph id="kicker" as="p" style={{ position: 'absolute', left: 132, top: 884, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 28, letterSpacing: '0.1em', color: 'var(--color-bg)', fontWeight: 500 }}>
        SLIDELAB / EFFECTS
      </Morph>
      <Stagger delay={0.1} stagger={0.12} style={{ position: 'absolute', left: 940, top: 250, width: 884, display: 'grid', gap: 20 }}>
        <div style={row}><span style={n}>01</span><span style={{ fontSize: 44, fontWeight: 600, letterSpacing: '-0.02em' }}>Same id, new place</span></div>
        <div style={row}><span style={n}>02</span><span style={{ fontSize: 44, fontWeight: 600, letterSpacing: '-0.02em' }}>Step to step, or slide to slide</span></div>
        <div style={row}><span style={n}>03</span><span style={{ fontSize: 44, fontWeight: 600, letterSpacing: '-0.02em' }}>Press back half way: it reverses</span></div>
      </Stagger>
    </div>
  ),
})
