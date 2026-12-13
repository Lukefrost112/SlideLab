import { defineSlide, SplitText, TypeWindow } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)', zIndex: 5 } as const
const cap = { position: 'absolute', left: 96, bottom: 72, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.06em', color: 'var(--color-fg)', zIndex: 5 } as const

// What is behind the letters: a glowing core with rings, like looking down into a cell.
function Core() {
  return (
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle at 50% 50%, #ffb066 0%, #ff7a2f 18%, #8a2f12 42%, #2a0f12 70%, #0e0f12 100%)' }}>
      <svg viewBox="0 0 1920 1080" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden="true">
        {[120, 220, 330, 450, 580, 720, 870].map((r, i) => (
          <circle key={r} cx="960" cy="540" r={r} fill="none" stroke={`rgba(255,235,210,${0.5 - i * 0.06})`} strokeWidth={4 - i * 0.3} />
        ))}
      </svg>
    </div>
  )
}

export default defineSlide({
  title: 'Fly through a letter',
  steps: ['outside', 'inside'],
  transition: 'fade',
  notes: 'Giant letters are a window onto another scene. On the next step the camera flies through the stroke of a letter and the scene fills the screen.',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <TypeWindow text="CELL" size={620} through={{ outside: 0, inside: 1 }}>
        <Core />
      </TypeWindow>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 200, background: 'linear-gradient(0deg, rgba(14,15,18,0.85), rgba(14,15,18,0))', zIndex: 4 }} />
      <p data-lab-allow="contrast" style={label}>16 / WINDOW</p>
      <SplitText as="p" at="outside" until="inside" by="chars" effect="fade" style={cap}>THE LETTERS ARE A WINDOW</SplitText>
      <SplitText as="p" at="inside" by="chars" effect="fade" style={cap}>THE CAMERA WENT THROUGH THE STROKE OF THE C</SplitText>
      <div data-lab-allow="contrast"><SplitText as="div" at="inside" by="words" effect="rise" delay={1.5} style={{ position: 'absolute', left: 0, right: 0, top: 440, textAlign: 'center', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 120, letterSpacing: '-0.02em', color: '#0a0504', zIndex: 4 }}>Inside the cell</SplitText></div>
    </div>
  ),
})
