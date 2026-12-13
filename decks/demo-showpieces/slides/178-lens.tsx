import { defineSlide, Lens, SplitText } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)', zIndex: 5 } as const
const cap = { position: 'absolute', left: 96, bottom: 72, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.06em', color: 'var(--color-fg)', zIndex: 5 } as const

const COLS = 8
const ROWS = 4
const T = (i: number) => (i === 11 ? 58 : i === 22 ? 47 : 28 + ((i * 7) % 6))
const X0 = 180, Y0 = 250, DX = 195, DY = 150

export default defineSlide({
  title: 'A glass lens',
  steps: ['none', 'hot', 'warm'],
  transition: 'fade',
  notes: 'A disc of liquid glass bends and magnifies what is under it. It moves to the hottest cell, then to the next. While presenting, a finger or the pointer can carry it.',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Lens
        targets={{ none: { x: 960, y: 540, r: 200, show: 0 }, hot: { x: X0 + 3 * DX + 80, y: Y0 + 1 * DY + 55, r: 190 }, warm: { x: X0 + 6 * DX + 80, y: Y0 + 2 * DY + 55, r: 190 } }}
      >
        <div style={{ position: 'absolute', inset: 0 }}>
          {Array.from({ length: COLS * ROWS }, (_, i) => {
            const t = T(i)
            const hot = t > 55, warm = t > 45 && !hot
            return (
              <div key={i} style={{ position: 'absolute', left: X0 + (i % COLS) * DX, top: Y0 + Math.floor(i / COLS) * DY, width: 160, height: 110, borderRadius: 16, background: hot ? '#ff7a2f' : warm ? '#a8541f' : '#2a3038', border: '3px solid rgba(239,233,221,0.35)', display: 'grid', placeItems: 'center', fontFamily: 'var(--font-mono)', fontSize: 34, color: hot ? '#1a0a06' : 'var(--color-fg)' }}>
                {t} °C
              </div>
            )
          })}
        </div>
      </Lens>
      <p data-lab-allow="contrast" style={label}>19 / LENS</p>
      <SplitText as="p" at="none" until="hot" by="chars" effect="fade" style={cap}>A PACK OF CELLS, EVERY ONE WITH A READING</SplitText>
      <SplitText as="p" at="hot" until="warm" by="chars" effect="fade" style={cap}>THE GLASS FINDS THE HOTTEST CELL</SplitText>
      <SplitText as="p" at="warm" by="chars" effect="fade" style={cap}>AND THEN THE NEXT ONE</SplitText>
    </div>
  ),
})
