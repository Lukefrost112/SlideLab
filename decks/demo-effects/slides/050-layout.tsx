import { CountUp, defineSlide, Draw, Highlight, Mask, Stagger } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-muted)' } as const
const card = { background: 'var(--color-surface)', borderRadius: 20, padding: '24px 36px', boxShadow: '0 1px 0 rgba(255,255,255,0.05) inset, 0 24px 48px -24px rgba(0,0,0,0.6)' } as const

export default defineSlide({
  title: 'Layout motion',
  steps: ['cards', 'draw', 'mark'],
  transition: 'wipe',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <p style={label}>02 / LAYOUT</p>
      <Stagger at="cards" style={{ position: 'absolute', left: 96, top: 170, width: 760, display: 'grid', gap: 24 }}>
        {[
          ['Frames per second', 60, ''],
          ['Letters per word', 7, ''],
          ['Contexts alive', 3, ' of 8'],
        ].map(([name, n, suffix]) => (
          <div key={String(name)} style={card}>
            <div style={{ fontSize: 28, color: 'var(--color-muted)', marginBottom: 10, lineHeight: 1.2 }}>{name}</div>
            <div style={{ fontSize: 80, fontWeight: 700, letterSpacing: "-0.04em", lineHeight: 1.1 }}>
              <CountUp to={Number(n)} at="cards" delay={0.2} />
              <span style={{ fontSize: 40, color: 'var(--color-muted)', fontWeight: 500 }}>{suffix}</span>
            </div>
          </div>
        ))}
      </Stagger>
      <Mask shape="circle" at="draw" origin={[30, 60]} duration={1} style={{ position: 'absolute', left: 940, top: 170, width: 884, height: 560, borderRadius: 24, background: 'var(--color-surface)' }}>
        <Draw at="draw" viewBox="0 0 884 560" width={884} height={560} fill="none" stroke="var(--color-accent)" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" duration={1.8} delay={0.2}>
          <path d="M60 470 C 180 470, 200 330, 320 340 S 500 120, 620 190 S 760 90, 824 80" />
          <path d="M60 500 H 824" stroke="var(--color-muted)" strokeWidth={2} />
          <circle cx={824} cy={80} r={14} fill="var(--color-accent)" />
        </Draw>
      </Mask>
      <p style={{ position: 'absolute', left: 96, top: 850, width: 1500, margin: 0, fontSize: 56, lineHeight: 1.25, fontWeight: 600, letterSpacing: '-0.02em' }}>
        Strokes draw, numbers count, and the one thing that matters gets a <Highlight at="mark">marker behind it</Highlight>.
      </p>
    </div>
  ),
})
