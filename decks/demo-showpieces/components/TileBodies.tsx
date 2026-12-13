import type { ReactNode } from 'react'
import { Assemble, Beam, Curtain, FlowField, Lens, Retro, RollNumber, Spotlight, Stack3D, StackType, TypeWindow, WaveType } from 'slidelab'
import { TILE } from './Tile.tsx'

// Small versions of the demo slides, for the gallery: a 1920x1080 stage scaled to the tile, so the same units and the same real components
// are used. Each one expects to sit inside a <StepLoop> that gives it the steps named here.

export function Stage(props: { children: ReactNode }) {
  const k = TILE.w / 1920
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: 0, top: (TILE.h - 1080 * k) / 2, width: 1920, height: 1080, transform: `scale(${k})`, transformOrigin: '0 0' }}>{props.children}</div>
    </div>
  )
}

const big = { fontFamily: 'var(--font-display)', fontWeight: 800, color: 'var(--color-fg)' } as const

export function SpotlightBody() {
  const at = [[560, 360], [1360, 360], [560, 740], [1360, 740]] as const
  const names = ['Heat', 'Charge', 'Rest', 'Empty']
  return (
    <Stage>
      <Spotlight
        targets={{
          a: { x: 960, y: 540, w: 1500, h: 900, dim: 0 },
          b: { x: at[0][0], y: at[0][1], w: 520, h: 280 },
          c: { x: at[1][0], y: at[1][1], w: 520, h: 280 },
          d: { x: at[3][0], y: at[3][1], w: 520, h: 280 },
        }}
      >
        {names.map((n, i) => (
          <div key={n} style={{ ...big, position: 'absolute', left: at[i]![0] - 260, top: at[i]![1] - 70, width: 520, fontSize: 130, textAlign: 'center', color: i === 0 ? 'var(--color-accent)' : 'var(--color-fg)' }}>{n}</div>
        ))}
      </Spotlight>
    </Stage>
  )
}

export function BeamBody() {
  const nodes = [['Grid', 260, 540], ['Pack', 960, 540], ['Motor', 1620, 330], ['Heat', 1620, 750]] as const
  const lines = ['M410 540 L810 540', 'M1110 540 C1400 540 1400 330 1470 330', 'M1110 540 C1400 540 1400 750 1470 750']
  return (
    <Stage>
      <svg viewBox="0 0 1920 1080" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden="true">
        {lines.map((d, i) => <path key={i} d={d} fill="none" stroke="rgba(239,233,221,0.35)" strokeWidth="5" />)}
      </svg>
      {nodes.map(([t, x, y]) => (
        <div key={t} style={{ ...big, position: 'absolute', left: x - 150, top: y - 75, width: 300, height: 150, borderRadius: 28, border: '5px solid var(--color-fg)', display: 'grid', placeItems: 'center', fontSize: 66, background: 'rgba(239,233,221,0.08)' }}>{t}</div>
      ))}
      <Beam paths={lines} line={false} flow={{ a: { amount: 3, speed: 0.4 } }} length={160} width={12} />
    </Stage>
  )
}

export function StackBody() {
  const cards = [['LFP', '#2f6f5e'], ['NMC', '#a8541f'], ['NCA', '#6b3c8c'], ['LTO', '#2d6a9a']] as const
  return (
    <Stage>
      <Stack3D front={{ a: 0, b: 1, c: 2, d: 3 }} card={[900, 520]} at={[900, 560]} gap={300} duration={0.9}>
        {cards.map(([n, c]) => (
          <div key={n} style={{ width: '100%', height: '100%', borderRadius: 40, background: `linear-gradient(150deg, ${c}, color-mix(in srgb, ${c} 35%, #0e0f12))`, boxShadow: '0 0 0 5px rgba(239,233,221,0.5) inset', padding: 60, boxSizing: 'border-box', ...big, fontSize: 260 }}>{n}</div>
        ))}
      </Stack3D>
    </Stage>
  )
}

export function TypeBody() {
  return (
    <Stage>
      <div style={{ ...big, position: 'absolute', left: 90, top: 100, width: 1740, fontSize: 210, lineHeight: 1.02, letterSpacing: '-0.03em' }}>
        <WaveType text="Every charge is a small wave" amount={{ a: 1, b: 0.3, c: 0 }} amplitude={0.14} speed={0.8} />
      </div>
      <div style={{ ...big, position: 'absolute', left: 90, top: 640, fontSize: 270, color: 'var(--color-accent)' }}>
        <RollNumber value={{ a: 0, b: 1000, c: 1000 }} digits={4} duration={1.8} />
      </div>
      <div style={{ ...big, position: 'absolute', right: 90, top: 600 }}>
        <StackType at="c" lines={['HEAT', 'SHORTENS', 'LIFE']} width={480} />
      </div>
    </Stage>
  )
}

export function AssembleBody() {
  const parts = [['#6d6a62', 1], ['#5aa4ba', 0], ['#ff7a2f', -1], ['#d8d2c4', -2]] as const
  return (
    <Stage>
      <Assemble assembled={{ a: 0, b: 1 }} spread={1100} stagger={0.7} duration={1.6}>
        {parts.map(([c, z]) => <div key={z} style={{ position: 'absolute', left: 560, top: 250, width: 800, height: 480, borderRadius: 36, background: c, transform: `rotateX(58deg) rotateZ(-32deg) translateZ(${z * 95}px)` }} />)}
      </Assemble>
    </Stage>
  )
}

export function CurtainBody() {
  return (
    <Stage>
      <Curtain open={{ a: 0, b: 1 }} duration={1.4}>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', ...big, fontSize: 420, letterSpacing: '-0.04em', color: 'var(--color-accent)' }}>92 %</div>
      </Curtain>
    </Stage>
  )
}

export function WindowBody() {
  return (
    <Stage>
      <TypeWindow text="CELL" size={620} through={{ a: 0, b: 1 }} duration={2}>
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle at 50% 50%, #ffb066 0%, #ff7a2f 18%, #8a2f12 42%, #2a0f12 70%, #0e0f12 100%)' }} />
      </TypeWindow>
    </Stage>
  )
}

export function FlowBody() {
  return (
    <Stage>
      <FlowField flow="cylinder" count={1500} />
    </Stage>
  )
}

export function RetroBody() {
  return (
    <Stage>
      <Retro kind="vhs" amount={{ a: 0, b: 1, c: 0 }}>
        <Retro kind="duotone" amount={{ a: 0, b: 0, c: 1 }}>
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg, #1b2a34 0%, #0e0f12 60%)' }}>
            <div style={{ ...big, position: 'absolute', left: 120, top: 280, width: 1680, fontSize: 230, lineHeight: 0.95, letterSpacing: '-0.03em' }}>
              Charging <span style={{ color: 'var(--color-accent)' }}>80&nbsp;%</span> in 18 minutes
            </div>
          </div>
        </Retro>
      </Retro>
    </Stage>
  )
}

export function LensBody() {
  const cells = Array.from({ length: 24 }, (_, i) => i)
  return (
    <Stage>
      <Lens targets={{ a: { x: 520, y: 400, r: 230 }, b: { x: 1280, y: 640, r: 230 }, c: { x: 520, y: 400, r: 230 } }} duration={1.4}>
        <div style={{ position: 'absolute', inset: 0 }}>
          {cells.map((i) => (
            <div key={i} style={{ position: 'absolute', left: 190 + (i % 6) * 250, top: 190 + Math.floor(i / 6) * 190, width: 210, height: 140, borderRadius: 20, background: i === 8 ? '#ff7a2f' : '#2a3038', border: '4px solid rgba(239,233,221,0.35)', display: 'grid', placeItems: 'center', ...big, fontSize: 50, color: i === 8 ? '#1a0a06' : undefined }}>{i === 8 ? 58 : 28 + ((i * 7) % 6)}</div>
          ))}
        </div>
      </Lens>
    </Stage>
  )
}
