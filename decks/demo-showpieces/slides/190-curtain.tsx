import { defineSlide, Curtain, SplitText } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)', zIndex: 5 } as const
const cap = { position: 'absolute', left: 96, bottom: 72, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.06em', color: 'var(--color-fg)', zIndex: 5 } as const

export default defineSlide({
  title: 'Curtain up',
  steps: ['closed', 'open', 'closed-again'],
  transition: 'fade',
  notes: 'The curtains part to show the answer and can close again.',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Curtain open={{ closed: 0, open: 1, 'closed-again': 0 }}>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 280, lineHeight: 1, letterSpacing: '-0.04em', color: 'var(--color-accent)' }}>92 %</div>
            <div style={{ marginTop: 20, fontSize: 56, color: 'var(--color-fg)' }}>of the lithium can be recycled</div>
          </div>
        </div>
      </Curtain>
      <p data-lab-allow="contrast" style={label}>CURTAIN</p>
      <SplitText as="p" at="open" until="closed-again" by="chars" effect="fade" style={cap}>SAMPLE NUMBER. THE CURTAINS CLOSE AGAIN</SplitText>
    </div>
  ),
})
