import { defineSlide, Retro, SplitText } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)', zIndex: 5 } as const
const cap = { position: 'absolute', left: 96, bottom: 72, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.06em', color: 'var(--color-fg)', zIndex: 5 } as const

function Board() {
  return (
    <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg, #1b2a34 0%, #0e0f12 60%)' }}>
      <div style={{ position: 'absolute', left: 140, top: 160, width: 1640, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 190, lineHeight: 0.98, letterSpacing: '-0.03em', color: 'var(--color-fg)' }}>
        Charging <span style={{ color: 'var(--color-accent)' }}>80&nbsp;%</span> in 18 minutes
      </div>
      <div style={{ position: 'absolute', left: 140, top: 760, display: 'flex', gap: 40 }}>
        {['400 V', '150 kW', '4C'].map((t) => (
          <div key={t} style={{ fontFamily: 'var(--font-mono)', fontSize: 54, padding: '14px 30px', border: '4px solid var(--color-fg)', borderRadius: 18, color: 'var(--color-fg)' }}>{t}</div>
        ))}
      </div>
    </div>
  )
}

export default defineSlide({
  title: 'Retro looks',
  steps: ['plain', 'crt', 'vhs', 'duotone', 'print'],
  transition: 'fade',
  notes: 'The same slide through four looks: an old screen, a tape, a two-colour print, a halftone print. The words stay real.',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Retro kind="crt" amount={{ plain: 0, crt: 1, vhs: 0, duotone: 0, print: 0 }}>
        <Retro kind="vhs" amount={{ plain: 0, crt: 0, vhs: 1, duotone: 0, print: 0 }}>
          <Retro kind="duotone" amount={{ plain: 0, crt: 0, vhs: 0, duotone: 1, print: 0 }}>
            <Retro kind="print" amount={{ plain: 0, crt: 0, vhs: 0, duotone: 0, print: 1 }} duo={['#0f2540', '#f4ead5']}>
              <Board />
            </Retro>
          </Retro>
        </Retro>
      </Retro>
      <p data-lab-allow="contrast" style={label}>LOOK</p>
      <SplitText as="p" at="plain" until="crt" by="chars" effect="fade" style={cap}>SAMPLE NUMBERS. THE SLIDE AS IT IS</SplitText>
      <SplitText as="p" at="crt" until="vhs" by="chars" effect="fade" style={cap}>AN OLD SCREEN</SplitText>
      <SplitText as="p" at="vhs" until="duotone" by="chars" effect="fade" style={cap}>A TAPE</SplitText>
      <SplitText as="p" at="duotone" until="print" by="chars" effect="fade" style={cap}>TWO COLOURS</SplitText>
      <SplitText as="p" at="print" by="chars" effect="fade" style={cap}>A HALFTONE PRINT</SplitText>
    </div>
  ),
})
