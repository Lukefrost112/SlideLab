import { defineSlide, Stack3D, SplitText } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)', zIndex: 5 } as const
const cap = { position: 'absolute', left: 96, bottom: 72, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.06em', color: 'var(--color-fg)', zIndex: 5 } as const

const CHEM = [
  { n: 'LFP', d: 'Safe and long-lived. Heavier for the same energy.', c: '#2f6f5e', e: '160 Wh/kg' },
  { n: 'NMC', d: 'The common choice in cars: a balance of range and life.', c: '#a8541f', e: '250 Wh/kg' },
  { n: 'NCA', d: 'Very high energy, careful cooling.', c: '#6b3c8c', e: '260 Wh/kg' },
  { n: 'LTO', d: 'Charges in minutes and lasts for ages. Low energy.', c: '#2d6a9a', e: '80 Wh/kg' },
  { n: 'Na-ion', d: 'No lithium at all. Cheap, still young.', c: '#7a7a2e', e: '140 Wh/kg' },
]

export default defineSlide({
  title: 'A deck of chemistries',
  steps: ['a', 'b', 'c', 'd', 'e'],
  transition: 'fade',
  notes: 'Five cards in a deep stack. Each step brings the next to the front; the one before swings up and away.',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Stack3D front={{ a: 0, b: 1, c: 2, d: 3, e: 4 }} card={[980, 560]} at={[1000, 560]} gap={300}>
        {CHEM.map((c) => (
          <div key={c.n} style={{ width: '100%', height: '100%', borderRadius: 36, background: `linear-gradient(150deg, ${c.c}, color-mix(in srgb, ${c.c} 35%, #0e0f12))`, boxShadow: '0 40px 80px -20px rgba(0,0,0,0.7), 0 0 0 3px rgba(239,233,221,0.5) inset', padding: '56px 64px', boxSizing: 'border-box', color: '#efe9dd' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 200, lineHeight: 1, letterSpacing: '-0.03em' }}>{c.n}</div>
            <div style={{ marginTop: 24, fontSize: 46, lineHeight: 1.25, maxWidth: 760 }}>{c.d}</div>
            <div style={{ position: 'absolute', right: 64, bottom: 44, fontFamily: 'var(--font-mono)', fontSize: 40, letterSpacing: '0.04em' }}>{c.e}</div>
          </div>
        ))}
      </Stack3D>
      <p data-lab-allow="contrast" style={label}>STACK</p>
      <SplitText as="p" at="a" until="c" by="chars" effect="fade" style={cap}>SAMPLE VALUES. EACH STEP BRINGS A CARD</SplitText>
      <SplitText as="p" at="c" by="chars" effect="fade" style={cap}>SAMPLE VALUES. THE LAST ONE SWINGS AWAY</SplitText>
    </div>
  ),
})
