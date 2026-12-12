import { CountUp, defineSlide, SplitText } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-muted)' } as const
const display = { margin: 0, fontWeight: 700, letterSpacing: '-0.045em', lineHeight: 1.02 } as const

export default defineSlide({
  title: 'Text that arrives',
  steps: ['rise', 'scramble', 'weight'],
  transition: 'push',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <p style={label}>01 / TYPE</p>
      <SplitText as="h2" at="rise" by="words" effect="rise" style={{ ...display, position: 'absolute', left: 96, top: 190, fontSize: 168 }}>
        Motion that explains.
      </SplitText>
      <SplitText
        as="p"
        at="scramble"
        by="chars"
        effect="scramble"
        stagger={0.035}
        style={{ position: 'absolute', left: 100, top: 520, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 54, fontWeight: 500, letterSpacing: '0.02em', color: 'var(--color-accent-2)' }}
      >
        SEEDED / SEEKABLE / EXACT
      </SplitText>
      <SplitText as="h3" at="weight" by="chars" effect="weight" stagger={0.045} style={{ ...display, position: 'absolute', left: 96, top: 660, fontSize: 168, color: 'var(--color-accent)' }}>
        Heavier, in steps.
      </SplitText>
      <div style={{ position: 'absolute', right: 96, top: 80, textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', color: 'var(--color-muted)' }}>
        <CountUp to={30} suffix=" ms" duration={1.2} style={{ color: 'var(--color-fg)' }} /> per letter
      </div>
    </div>
  ),
})
