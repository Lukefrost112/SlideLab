import { defineSlide, Assemble, SplitText } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)', zIndex: 5 } as const
const cap = { position: 'absolute', left: 96, bottom: 72, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.06em', color: 'var(--color-fg)', zIndex: 5 } as const

// the parts of a cell, as slabs of an exploded view that come together
const PARTS = [
  { t: 'Casing', c: 'rgba(239,233,221,0.18)', edge: 'rgba(239,233,221,0.85)' },
  { t: 'Anode', c: '#6d6a62', edge: '#a9a597' },
  { t: 'Separator', c: 'rgba(90,164,186,0.85)', edge: '#9fd2e0' },
  { t: 'Cathode', c: '#ff7a2f', edge: '#ffb98a' },
  { t: 'Collector', c: '#d8d2c4', edge: '#fff7e6' },
]

export default defineSlide({
  title: 'The parts come together',
  steps: ['apart', 'together', 'apart-again'],
  pdf: ['together'],
  transition: 'fade',
  notes: 'Five parts start scattered in space and fly into their places one after another. Going back lets them fall apart again.',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Assemble assembled={{ apart: 0, together: 1, 'apart-again': 0 }} spread={1100} stagger={0.7}>
        {PARTS.map((p, i) => (
          <div key={p.t} style={{ position: 'absolute', left: 640, top: 270, width: 760, height: 460, borderRadius: 36, background: p.c, border: `4px solid ${p.edge}`, boxSizing: 'border-box', boxShadow: '0 40px 60px rgba(0,0,0,0.45)', transform: `rotateX(58deg) rotateZ(-32deg) translateZ(${(2 - i) * 92}px)` }} />
        ))}
      </Assemble>
      <ul style={{ position: 'absolute', left: 96, top: 300, margin: 0, padding: 0, listStyle: 'none', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 52, lineHeight: 1.5, color: 'var(--color-fg)' }}>
        {PARTS.map((p) => (
          <li key={p.t} style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
            <span style={{ width: 34, height: 34, borderRadius: 10, background: p.c, border: `3px solid ${p.edge}` }} />
            {p.t}
          </li>
        ))}
      </ul>
      <p data-lab-allow="contrast" style={label}>ASSEMBLE</p>
      <SplitText as="p" at="together" until="apart-again" by="chars" effect="fade" style={cap}>FIVE PARTS FLY IN, ONE AFTER ANOTHER</SplitText>
    </div>
  ),
})
