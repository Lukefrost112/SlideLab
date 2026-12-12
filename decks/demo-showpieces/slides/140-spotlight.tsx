import { defineSlide, Spotlight, SplitText } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)', zIndex: 60 } as const
const cap = { position: 'absolute', left: 96, bottom: 72, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.06em', color: 'var(--color-fg)', zIndex: 60 } as const

const FACTS = [
  { big: 'Heat', small: 'Every 10 degrees warmer roughly doubles the ageing rate.' },
  { big: 'Fast charging', small: 'High current pushes lithium faster than the graphite can take it.' },
  { big: 'Full charge', small: 'Resting at 100 per cent strains both electrodes.' },
  { big: 'Deep discharge', small: 'Running to empty cracks the particles of the cathode.' },
]
// card centres on the 1920x1080 slide
const AT = [
  [520, 400],
  [1400, 400],
  [520, 780],
  [1400, 780],
]

export default defineSlide({
  title: 'What ages a battery: the light finds each cause',
  steps: ['all', 'heat', 'fast', 'full', 'deep', 'back'],
  transition: 'fade',
  notes: 'Four causes sit on the slide. The room goes dark and a light moves from one to the next. Move the pointer to carry the light yourself.',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Spotlight
        targets={{
          all: { x: 960, y: 540, w: 1500, h: 900, dim: 0 },
          heat: { x: AT[0]![0]! - 30, y: AT[0]![1]!, w: 640, h: 300 },
          fast: { x: AT[1]![0]! - 30, y: AT[1]![1]!, w: 640, h: 300 },
          full: { x: AT[2]![0]! - 30, y: AT[2]![1]!, w: 640, h: 300 },
          deep: { x: AT[3]![0]! - 30, y: AT[3]![1]!, w: 640, h: 300 },
          back: { x: 960, y: 540, w: 1500, h: 900, dim: 0 },
        }}
      >
        <h2 style={{ position: 'absolute', left: 96, top: 150, margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 96, letterSpacing: '-0.02em', color: 'var(--color-fg)' }}>Four things age a cell</h2>
        {FACTS.map((f, i) => (
          <div key={f.big} style={{ position: 'absolute', left: AT[i]![0]! - 420, top: AT[i]![1]! - 140 + 40, width: 840 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 84, lineHeight: 1, color: i === 0 ? 'var(--color-accent)' : 'var(--color-fg)' }}>{f.big}</div>
            <div style={{ marginTop: 16, fontSize: 38, lineHeight: 1.25, color: 'var(--color-fg)', maxWidth: 760 }}>{f.small}</div>
          </div>
        ))}
      </Spotlight>
      <p data-lab-allow="contrast" style={label}>10 / SPOTLIGHT</p>
      <SplitText as="p" at="heat" until="fast" by="chars" effect="fade" style={cap}>THE LIGHT GOES TO ONE CAUSE AT A TIME</SplitText>
      <SplitText as="p" at="fast" until="full" by="chars" effect="fade" style={cap}>THE REST OF THE ROOM STAYS DARK</SplitText>
      <SplitText as="p" at="full" until="deep" by="chars" effect="fade" style={cap}>MOVE THE POINTER OR A FINGER TO CARRY IT</SplitText>
      <SplitText as="p" at="deep" until="back" by="chars" effect="fade" style={cap}>THEN SWITCH THE LIGHTS BACK ON</SplitText>
    </div>
  ),
})
