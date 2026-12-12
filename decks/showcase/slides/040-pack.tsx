import { buildBatteryPack, defineSlide, FlowPath, HeatLegend, PartLabel, Rig, Scene, Slide, useStep } from 'slidelab'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'
import { COOLANT, CELLS, FRAMES, LIQUID, NAMES, coolantFlat, coolantRadius, coolantRoute, pack } from '../components/pack.ts'
import { Reveal } from 'slidelab'
import { Swap } from '../components/Swap.tsx'
import { Sample } from '../components/Sample.tsx'

const STEPS = ['assembled', 'exploded', 'plate', 'cut', 'field', 'flow', 'warms', 'law'] as const

/** The frame of the step the slide is on. */
function useFrame() {
  const step = useStep()
  let id: string = STEPS[0]
  for (const s of STEPS) if (step.reached(s)) id = s
  return FRAMES[id]
}

const Text = (p: { h: string; sub: string }) => (
  <div>
    <h1 className="sc-h" style={{ fontSize: 100, whiteSpace: 'nowrap' }}>{p.h}</h1>
    <p className="sc-p" style={{ marginTop: 20, color: 'var(--color-muted)', fontWeight: 600 }}>{p.sub}</p>
  </div>
)

// One model and one camera carry the whole story, from the closed pack to the law of heat carried. Only the state changes.
export default defineSlide({
  title: SCORE.pack.title,
  master: { section: SCORE.pack.section, tone: SCORE.pack.tone },
  transition: 'fade',
  steps: [
    { id: 'assembled', notes: 'Here is the pack, closed. It is a sealed case holding thousands of cells, wired together.' },
    { id: 'exploded', notes: 'Take it apart: a lid, the cells in modules, the strips that join them, the controller, a coolant plate and the tray they all sit in. Each part makes current, carries it, or takes heat away.' },
    { id: 'plate', notes: 'The part that matters for heat is the cooling plate. It sits under the cells, and liquid runs through it.' },
    { id: 'cut', notes: 'Cut the pack open. The cells stand in rows, with the plate below them.' },
    { id: 'field', notes: 'Colour the cells by temperature. The middle runs hottest, because heat from there has the longest way out. This picture is sample data.' },
    { id: 'flow', notes: 'A pump moves liquid through channels in the plate, under the cells.' },
    { id: 'warms', notes: 'The liquid enters cool and leaves warmer, because it picked up heat on the way. It has its own colour scale, because 3 degrees is too little to read on the cell scale. Both temperatures are sample data.' },
    { id: 'law', notes: 'The heat it carries off each second is the mass of liquid per second, times how much heat each kilogram holds per degree, times the warming. With these sample numbers, about one kilowatt.' },
  ],
  pdf: ['exploded', 'field', 'warms', 'law'],
  component: () => {
    const frame = useFrame()
    return (
      <Slide tone={SCORE.pack.tone} bleed>
        <Thermo slide="pack" />
        <Scene frame={frame}>
          <Rig
            rig={pack}
            names={NAMES}
            object={() => buildBatteryPack()}
            lighting="dark-rim"
            state={{ assembled: 'assembled', exploded: 'exploded', plate: ['exploded', 'plate'], cut: 'cutaway', field: 'field', flow: 'flow', warms: 'warms', law: 'law' }}
          />
          <PartLabel part="lid" at="exploded" until="plate" side="right">Lid</PartLabel>
          <PartLabel part="seal" at="exploded" until="plate" side="right">Seal</PartLabel>
          <PartLabel part="modules" at="exploded" until="plate" side="right">Cell modules</PartLabel>
          <PartLabel part="busbars" at="exploded" until="plate" side="right">Busbars</PartLabel>
          <PartLabel part="electronics" at="exploded" until="plate" side="right">Control electronics</PartLabel>
          <PartLabel part="tray" at="exploded" until="plate" side="right">Tray</PartLabel>
          <PartLabel part="coolantPlate" at="exploded" until="field" side="right">Cooling plate</PartLabel>
          <PartLabel part="modules" at="cut" until="field" side="right">Cell module</PartLabel>
          <FlowPath path={coolantRoute} follow="coolantPlate" at="flow" until="warms" ramp={LIQUID} range={[0, 1]} bend={0.012} radius={coolantRadius} flat={coolantFlat} count={260} />
          <FlowPath path={coolantRoute} follow="coolantPlate" at="warms" ramp={COOLANT.ramp} range={COOLANT.range} bend={0.012} radius={coolantRadius} flat={coolantFlat} count={260} />
        </Scene>

        <div className="sc-abs" style={{ left: 232, top: 96, width: 1500 }}>
          <Swap
            items={[
              { at: 'assembled', node: <Text h="A box of cells." sub="Thousands of cells, wired together and sealed in one case." /> },
              { at: 'exploded', node: <Text h="Take it apart." sub="Cells make current. Strips carry it. A plate takes the heat away." /> },
              { at: 'plate', node: <Text h="The plate." sub="It sits under the cells, with liquid inside." /> },
              { at: 'cut', node: <Text h="Cut it open." sub="Cells stand in rows, with the plate below them." /> },
              { at: 'field', node: <Text h="The middle runs hottest." sub="Heat from the middle has the longest way out." /> },
              { at: 'flow', node: <Text h="A pump moves liquid." sub="It runs back and forth through the plate, under the cells." /> },
              { at: 'warms', node: <Text h="It warms as it goes." sub="Cooler at the inlet, warmer at the outlet." /> },
              { at: 'law', node: <Text h="Q = ṁ · c · ΔT" sub="Heat per second, in watts, = liquid per second, in kg/s, × what 1 kg holds per degree × the warming." /> },
            ]}
          />
        </div>

        {/* Right strip: one legend at a time, each with its own numbers. */}
        <div className="sc-abs" style={{ left: 1600, top: 330, display: 'grid' }}>
          <div style={{ gridArea: '1 / 1' }}><HeatLegend range={CELLS.range} ramp={CELLS.ramp} unit={CELLS.unit} label="Cells" ticks={5} height={380} at="field" until="flow" /></div>
          <div style={{ gridArea: '1 / 1' }}><HeatLegend range={COOLANT.range} ramp={COOLANT.ramp} unit={COOLANT.unit} label="Liquid, own scale" ticks={4} height={380} at="warms" /></div>
        </div>
        <div className="sc-abs" style={{ left: 1560, top: 790, width: 280 }}>
          <Reveal at="law">
            <p className="sc-small sc-num" style={{ fontWeight: 700 }}>0.1 kg/s × 3 500 J/(kg·K) × 3 K ≈ 1 kW</p>
          </Reveal>
        </div>
        <Sample at="field">Sample data. Cells about 27 to 50 °C</Sample>
      </Slide>
    )
  },
})
