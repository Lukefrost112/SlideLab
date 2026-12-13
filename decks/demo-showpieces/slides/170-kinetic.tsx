import { defineSlide, RollNumber, SplitText, StackType, Ticker, WaveType } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)' } as const
const cap = { position: 'absolute', left: 96, bottom: 72, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.06em', color: 'var(--color-fg)' } as const

export default defineSlide({
  title: 'Type that moves',
  steps: ['wave', 'roll', 'stack'],
  transition: 'fade',
  notes: 'Three kinds of kinetic type. A headline that rides a wave, a number that rolls like an odometer, and a poster of lines that stack up to the same width.',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div style={{ position: 'absolute', left: 96, width: 1180, top: 160, textAlign: 'left', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 132, lineHeight: 1.2, letterSpacing: '-0.03em', color: 'var(--color-fg)' }}>
        <WaveType text="Every charge is a small wave" amount={{ wave: 1, roll: 0.35, stack: 0 }} amplitude={0.12} speed={0.8} />
      </div>
      <div style={{ position: 'absolute', left: 96, top: 560, display: 'flex', alignItems: 'flex-end', gap: 28, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 230, color: 'var(--color-accent)' }}>
        <RollNumber value={{ wave: 0, roll: 1000, stack: 1000 }} digits={4} duration={2.2} />
        <span style={{ fontSize: 70, color: 'var(--color-fg)', fontWeight: 600, marginBottom: 22 }}>cycles</span>
      </div>
      <div style={{ position: 'absolute', right: 96, top: 470, color: 'var(--color-fg)', fontFamily: 'var(--font-display)' }}>
        <StackType at="stack" lines={['HEAT', 'SHORTENS', 'LIFE']} width={470} />
      </div>
      <Ticker items={['CHARGE', 'DISCHARGE', 'REST', 'REPEAT']} speed={{ wave: 0.06, roll: 0.1, stack: 0.18 }} style={{ position: 'absolute', left: 0, right: 0, top: 880, fontFamily: 'var(--font-mono)', fontSize: 40, letterSpacing: '0.2em', color: 'var(--color-muted)' }} />
      <p data-lab-allow="contrast" style={label}>13 / TYPE</p>
      <SplitText as="p" at="wave" until="roll" by="chars" effect="fade" style={cap}>LETTERS RIDE A WAVE, A TICKER RUNS BELOW</SplitText>
      <SplitText as="p" at="roll" until="stack" by="chars" effect="fade" style={cap}>A NUMBER ROLLS LIKE AN ODOMETER</SplitText>
      <SplitText as="p" at="stack" by="chars" effect="fade" style={cap}>LINES STACK UP TO THE SAME WIDTH</SplitText>
    </div>
  ),
})
