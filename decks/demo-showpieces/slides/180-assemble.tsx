import { defineSlide, Assemble, SplitText } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)', zIndex: 5 } as const
const cap = { position: 'absolute', left: 96, bottom: 72, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.06em', color: 'var(--color-fg)', zIndex: 5 } as const

// the parts of a cell, as a stack of labelled slabs that come together
const PARTS = [
  { t: 'Casing', c: 'rgba(239,233,221,0.16)', y: 150, bd: '3px solid rgba(239,233,221,0.8)' },
  { t: 'Anode', c: '#6d6a62', y: 300 },
  { t: 'Separator', c: '#5aa4ba', y: 450 },
  { t: 'Cathode', c: '#ff7a2f', y: 600 },
  { t: 'Collector', c: '#d8d2c4', y: 750 },
]

export default defineSlide({
  title: 'The parts come together',
  steps: ['apart', 'together', 'apart-again'],
  transition: 'fade',
  notes: 'Five parts start scattered in space and fly into their places one after another. Going back lets them fall apart again.',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Assemble assembled={{ apart: 0, together: 1, 'apart-again': 0 }} spread={1100} stagger={0.7}>
        {PARTS.map((p) => (
          <div key={p.t} style={{ position: 'absolute', left: 460, top: p.y, width: 1000, height: 120, borderRadius: 24, background: p.c, border: p.bd, display: 'flex', alignItems: 'center', padding: '0 44px', boxSizing: 'border-box', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 60, color: p.t === 'Casing' ? 'var(--color-fg)' : '#0e0f12' }}>
            {p.t}
          </div>
        ))}
      </Assemble>
      <p data-lab-allow="contrast" style={label}>10 / ASSEMBLE</p>
      <SplitText as="p" at="together" until="apart-again" by="chars" effect="fade" style={cap}>FIVE PARTS FLY IN, ONE AFTER ANOTHER</SplitText>
    </div>
  ),
})
