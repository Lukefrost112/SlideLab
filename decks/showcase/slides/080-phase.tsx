import { defineSlide, Slide, useStepValue, useMotion, Reveal } from 'slidelab'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'
import { RAMP, tempColor } from '../components/ramp.ts'
import { WindowFrame } from '../components/Strip.tsx'
import { Sample } from '../components/Sample.tsx'
import { Lattice } from '../components/Lattice.tsx'
import { Swap } from '../components/Swap.tsx'

// Temperature against time for a cell with and without a phase change material (sample data).
// This chart has its own, larger scale (the key idea of the deck gets room): 20 degrees at the bottom of the window frame.
const X0 = 720
const X1 = 1560
const T_MAX = 60
const BASE = 860 // y of 20 degrees
const PX = 15 // pixels per degree
const tx = (min: number) => X0 + (min / T_MAX) * (X1 - X0)
const ty = (t: number) => BASE - (t - 20) * PX
const WITH: [number, number][] = [[0, 24], [20, 35], [42, 35], [60, 45]]
const WITHOUT: [number, number][] = [[0, 24], [60, 57]]
const path = (pts: [number, number][]) => pts.map(([m, t], i) => `${i ? 'L' : 'M'}${tx(m).toFixed(1)} ${ty(t).toFixed(1)}`).join('')
// every stop of the thermal ramp, placed at its own temperature on this chart's scale
const stops = RAMP.map(([t, c]) => <stop key={t} offset={(ty(t) - ty(RAMP[0]![0])) / (ty(RAMP.at(-1)![0]) - ty(RAMP[0]![0]))} stopColor={c} />)

export default defineSlide({
  title: SCORE.phase.title,
  master: { section: SCORE.phase.section, tone: SCORE.phase.tone },
  transition: 'morph',
  steps: [
    { id: 'solid', notes: 'The cooling material starts as a solid. Its particles sit in neat rows, and as the cell warms the material warms with it.' },
    { id: 'melting', notes: 'At its melting point the material starts to melt. All the heat goes into loosening the rows, so the temperature stays flat. The dotted line is what would happen without it.' },
    { id: 'liquid', notes: 'Once it is all liquid it heats again. By then the material has soaked up a lot of heat, and the cell stayed inside its window for a long time.' },
  ],
  component: () => {
    const m = useMotion(useStepValue({ solid: { reveal: 20 / 60, loose: 0, melt: 0 }, melting: { reveal: 42 / 60, loose: 0.55, melt: 1 }, liquid: { reveal: 1, loose: 1, melt: 1 } }, { duration: 1.2, ease: 'power2.inOut' }))
    const dotTemp = m.loose < 0.1 ? 30 : m.loose < 0.8 ? 35 : 44
    return (
      <Slide tone={SCORE.phase.tone} bleed>
        <Thermo slide="phase" />
        <WindowFrame left={X0 - 20} top={ty(40)} width={X1 - X0 + 40} height={ty(20) - ty(40)} thick={4} />
        <h1 className="sc-h sc-abs" style={{ left: 232, top: 96, fontSize: 100, whiteSpace: 'nowrap' }}>While it melts, it stays put.</h1>

        <div className="sc-abs" style={{ left: 232, top: 330, width: 364, height: 364, background: 'var(--ink)', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
          <Lattice cols={7} rows={7} gap={52} radius={11} loose={m.loose} colour={tempColor(dotTemp)} />
        </div>
        <div className="sc-abs" style={{ left: 232, top: 722, width: 400 }}>
          <Swap
            items={[
              { at: 'solid', node: <p className="sc-p" style={{ fontWeight: 800 }}>Solid: tidy rows.</p> },
              { at: 'melting', node: <p className="sc-p" style={{ fontWeight: 800 }}>Melting: the rows let go.</p> },
              { at: 'liquid', node: <p className="sc-p" style={{ fontWeight: 800 }}>Liquid: loose.</p> },
            ]}
          />
        </div>

        <svg className="sc-abs" style={{ left: 0, top: 0 }} width={1920} height={1080} viewBox="0 0 1920 1080">
          <defs>
            <linearGradient id="sc-heatline" gradientUnits="userSpaceOnUse" x1="0" y1={ty(RAMP[0]![0])} x2="0" y2={ty(RAMP.at(-1)![0])}>{stops}</linearGradient>
            <clipPath id="sc-reveal"><rect x={X0 - 20} y={0} width={tx(T_MAX * m.reveal) - X0 + 20 + 14} height={1080} /></clipPath>
          </defs>
          <line x1={X0 - 20} x2={X1 + 20} y1={ty(35)} y2={ty(35)} stroke="var(--color-fg)" strokeWidth={3} strokeDasharray="4 12" opacity={0.6} />
          <line x1={X0 - 20} x2={X1 + 20} y1={BASE + 2} y2={BASE + 2} stroke="var(--color-fg)" strokeWidth={4} />
          <g clipPath="url(#sc-reveal)" fill="none" strokeLinejoin="round" strokeLinecap="round">
            <g opacity={m.melt} strokeDasharray="1 24">
              <path d={path(WITHOUT)} stroke="var(--color-fg)" strokeWidth={22} />
              <path d={path(WITHOUT)} stroke="url(#sc-heatline)" strokeWidth={14} />
            </g>
            <path d={path(WITH)} stroke="var(--color-fg)" strokeWidth={20} />
            <path d={path(WITH)} stroke="url(#sc-heatline)" strokeWidth={11} />
          </g>
        </svg>
        {[20, 30, 40, 50].map((t) => (
          <p key={t} className="sc-label sc-abs sc-num" style={{ left: X0 - 110, width: 70, textAlign: 'right', top: ty(t) - 16, letterSpacing: 0, fontSize: 28, lineHeight: 1 }}>{t}°</p>
        ))}
        <p className="sc-label sc-abs" style={{ left: X0 - 20, top: BASE + 26, fontSize: 28 }}>Time since the start of a fast charge</p>

        <div className="sc-abs" style={{ left: 1000, top: 214, width: 560 }}>
          <Swap
            items={[
              { at: 'solid', node: <p className="sc-p" style={{ fontWeight: 700 }}>The cell and the material warm together.</p> },
              { at: 'melting', node: <p className="sc-p" style={{ fontWeight: 700 }}>Melting soaks up the heat. The temperature holds.</p> },
              { at: 'liquid', node: <p className="sc-p" style={{ fontWeight: 700 }}>All melted. It warms again, but much later.</p> },
            ]}
          />
        </div>
        <p className="sc-p sc-abs" style={{ left: X0 + 4, top: ty(35) - 52, fontSize: 30, fontWeight: 700 }}>Melts at 35 °C</p>
        <div className="sc-abs" style={{ left: tx(20) - 40, top: ty(35) + 24 }}>
          <Reveal at="melting" from={{ y: 20 }}>
            <p className="sc-h sc-num" style={{ fontSize: 150, whiteSpace: 'nowrap' }}>35 °C</p>
          </Reveal>
        </div>
        <p className="sc-p sc-abs" style={{ left: X1 + 40, top: ty(57) - 24, width: 260, fontSize: 38, fontWeight: 700, opacity: m.melt * (m.reveal > 0.95 ? 1 : 0) }}>Without the material</p>
        <p className="sc-p sc-abs" style={{ left: X1 + 40, top: ty(45) - 24, width: 260, fontSize: 38, fontWeight: 700, opacity: m.reveal > 0.95 ? 1 : 0 }}>With the material</p>
        <Sample>Sample data. Melting point rounded</Sample>
      </Slide>
    )
  },
})
