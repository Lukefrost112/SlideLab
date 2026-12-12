import { defineSlide, Slide, useStepValue, useMotion } from 'slidelab'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'
import { RAMP, tempColor } from '../components/ramp.ts'
import { SCALE, yOfTemp } from '../components/scale.ts'
import { WindowFrame } from '../components/Strip.tsx'
import { Sample } from '../components/Sample.tsx'
import { Lattice } from '../components/Lattice.tsx'
import { Swap } from '../components/Swap.tsx'

// Temperature against time for a cell with and without a phase change material (sample data).
const X0 = 912
const X1 = 1620
const T_MAX = 60
const tx = (min: number) => X0 + (min / T_MAX) * (X1 - X0)
const WITH: [number, number][] = [[0, 24], [20, 35], [42, 35], [60, 45]]
const WITHOUT: [number, number][] = [[0, 24], [20, 35], [60, 54]]
const path = (pts: [number, number][]) => pts.map(([m, t], i) => `${i ? 'L' : 'M'}${tx(m).toFixed(1)} ${yOfTemp(t).toFixed(1)}`).join('')
// every stop of the thermal ramp, placed by its own temperature on the thermometer's scale
const stops = RAMP.map(([t, c]) => <stop key={t} offset={(t - SCALE.lo) / (SCALE.hi - SCALE.lo)} stopColor={c} />)

export default defineSlide({
  title: SCORE.phase.title,
  master: { section: SCORE.phase.section, tone: SCORE.phase.tone },
  transition: 'morph',
  steps: [
    { id: 'solid', notes: 'The cooling material starts as a solid. Its particles sit in neat rows, and as the cell warms the material warms with it.' },
    { id: 'melting', notes: 'At its melting point the material starts to melt. All the heat goes into loosening the rows, so the temperature stays flat. The dashed line is what would happen without it.' },
    { id: 'liquid', notes: 'Once it is all liquid it heats again. By then the material has soaked up a lot of heat, and the cell stayed inside its window for a long time.' },
  ],
  component: () => {
    const m = useMotion(useStepValue({ solid: { reveal: 20 / 60, loose: 0, melt: 0 }, melting: { reveal: 42 / 60, loose: 0.55, melt: 1 }, liquid: { reveal: 1, loose: 1, melt: 1 } }, { duration: 1.2, ease: 'power2.inOut' }))
    const dotTemp = m.loose < 0.1 ? 28 : m.loose < 0.8 ? 35 : 44
    return (
      <Slide tone={SCORE.phase.tone} bleed>
        <Thermo slide="phase" />
        <WindowFrame left={X0 - 40} top={yOfTemp(40)} width={1816 - X0 + 40} height={yOfTemp(20) - yOfTemp(40)} thick={4} />
        <h1 className="sc-h sc-abs" style={{ left: 232, top: 96, fontSize: 104, width: 620 }}>While it melts, it stays put.</h1>

        <div className="sc-abs" style={{ left: 232, top: 480, width: 456, height: 456, background: '#0c0e11', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
          <Lattice cols={7} rows={7} gap={62} radius={13} loose={m.loose} colour={tempColor(dotTemp === 28 ? 30 : dotTemp)} />
        </div>
        <p className="sc-label sc-abs" style={{ left: 232, top: 944, fontSize: 28 }}>Solid, then liquid</p>

        <svg className="sc-abs" style={{ left: 0, top: 0 }} width={1920} height={1080} viewBox="0 0 1920 1080">
          <defs>
            <linearGradient id="sc-heatline" gradientUnits="userSpaceOnUse" x1="0" y1={SCALE.bottom} x2="0" y2={SCALE.top}>{stops}</linearGradient>
            <clipPath id="sc-reveal"><rect x={X0 - 20} y={0} width={(tx(T_MAX * m.reveal) - X0) + 20} height={1080} /></clipPath>
          </defs>
          <line x1={X0 - 40} x2={1816} y1={yOfTemp(0)} y2={yOfTemp(0)} stroke="var(--color-fg)" strokeWidth={4} />
          <g clipPath="url(#sc-reveal)" fill="none" strokeLinejoin="round" strokeLinecap="round">
            <g opacity={m.melt} strokeDasharray="1 24">
              <path d={path(WITHOUT)} stroke="var(--color-fg)" strokeWidth={22} />
              <path d={path(WITHOUT)} stroke="url(#sc-heatline)" strokeWidth={14} />
            </g>
            <path d={path(WITH)} stroke="var(--color-fg)" strokeWidth={20} />
            <path d={path(WITH)} stroke="url(#sc-heatline)" strokeWidth={11} />
          </g>
        </svg>
        <p className="sc-label sc-abs" style={{ left: X0 - 40, top: yOfTemp(0) + 16, fontSize: 28 }}>Time, from the start of a fast charge</p>
        <p className="sc-p sc-abs" style={{ left: 1650, top: yOfTemp(54) - 18, width: 170, fontSize: 36, fontWeight: 700, opacity: m.melt * (m.reveal > 0.95 ? 1 : 0) }}>Without</p>
        <p className="sc-p sc-abs" style={{ left: 1650, top: yOfTemp(45) - 18, width: 170, fontSize: 36, fontWeight: 700, opacity: m.reveal > 0.95 ? 1 : 0 }}>With</p>
        <div className="sc-abs" style={{ left: X0, top: 104, width: 904 }}>
          <Swap
            items={[
              { at: 'solid', node: <div><h2 className="sc-h" style={{ fontSize: 140 }}>Warming up</h2><p className="sc-p" style={{ marginTop: 28 }}>The cell heats the material.</p></div> },
              { at: 'melting', node: <div><h2 className="sc-h sc-num" style={{ fontSize: 240 }}>35 °C</h2><p className="sc-p" style={{ marginTop: 40 }}>The melting point. Heat goes in; the temperature holds.</p></div> },
              { at: 'liquid', node: <div><h2 className="sc-h" style={{ fontSize: 140 }}>All melted</h2><p className="sc-p" style={{ marginTop: 28 }}>Now it warms again. The soak is used up.</p></div> },
            ]}
          />
        </div>
        <Sample>Sample data. Melting point rounded</Sample>
      </Slide>
    )
  },
})
