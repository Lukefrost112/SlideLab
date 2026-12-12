import { defineSlide, Morph, useStep } from 'slidelab'
import type { CSSProperties } from 'react'

const layouts: Record<string, CSSProperties[]> = {
  grid: [
    { left: 96, top: 250, width: 420, height: 300 },
    { left: 540, top: 250, width: 420, height: 300 },
    { left: 96, top: 574, width: 420, height: 300 },
    { left: 540, top: 574, width: 420, height: 300 },
  ],
  row: [
    { left: 96, top: 420, width: 410, height: 330 },
    { left: 530, top: 420, width: 410, height: 330 },
    { left: 964, top: 420, width: 410, height: 330 },
    { left: 1398, top: 420, width: 410, height: 330 },
  ],
  stack: [
    { left: 96, top: 250, width: 1728, height: 124 },
    { left: 96, top: 398, width: 1728, height: 124 },
    { left: 96, top: 546, width: 1728, height: 124 },
    { left: 96, top: 694, width: 1728, height: 124 },
  ],
}
const fills = ['var(--color-accent)', 'var(--color-accent-2)', 'var(--color-surface)', 'var(--color-fg)']
const ink = ['var(--color-bg)', 'var(--color-bg)', 'var(--color-fg)', 'var(--color-bg)']
const names = ['Fade', 'Push', 'Iris', 'Morph']

function Chips() {
  const step = useStep()
  const l = layouts[step.id]!
  return (
    <>
      {names.map((name, i) => (
        <Morph
          key={name}
          id={`chip-${name}`}
          style={{ position: 'absolute', ...l[i], borderRadius: step.is('row') ? 28 : 36, background: fills[i], color: ink[i], padding: '0 36px', display: 'flex', alignItems: 'center', fontSize: step.is('stack') ? 52 : 64, fontWeight: 700, letterSpacing: '-0.03em' }}
        >
          {name}
        </Morph>
      ))}
    </>
  )
}

export default defineSlide({
  title: 'Morph step to step',
  steps: ['grid', 'row', 'stack'],
  transition: 'iris',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <p style={{ position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 28, letterSpacing: '0.08em', color: 'var(--color-muted)' }}>01 / MORPH, STEP TO STEP</p>
      <Chips />
    </div>
  ),
})
