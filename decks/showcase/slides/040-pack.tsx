import { buildBatteryPack, defineSlide, FlowPath, HeatLegend, PartLabel, Rig, Scene, Slide } from 'slidelab'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'
import { COOLANT, CELLS, NAMES, coolantFlat, coolantRadius, coolantRoute, pack } from '../components/pack.ts'
import { Reveal } from 'slidelab'
import { Headlines } from '../components/Headlines.tsx'
import { Sample } from '../components/Sample.tsx'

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
    { id: 'flow', notes: 'A pump moves liquid through channels in the plate, under the cells. Its colour shows its temperature, on a scale of its own, because the change is only 3 degrees. Both temperatures are sample data.' },
    { id: 'warms', notes: 'The liquid enters cool and leaves warmer, because it picked up heat on the way: 25 degrees in, 28 out. Three degrees is too little to read on the cell scale, so the liquid has a scale of its own.' },
    { id: 'law', notes: 'The heat it carries off each second is the mass of liquid per second, times how much heat each kilogram holds per degree, times the warming. With these sample numbers, about one kilowatt.' },
  ],
  pdf: ['exploded', 'field', 'warms', 'law'],
  component: () => {
    return (
      <Slide tone={SCORE.pack.tone} bleed>
        <Thermo slide="pack" />
        <Scene>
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
          <FlowPath path={coolantRoute} follow="coolantPlate" at="flow" ramp={COOLANT.ramp} range={COOLANT.range} bend={0.012} radius={coolantRadius} flat={coolantFlat} count={260} />
        </Scene>

        <div className="sc-abs" style={{ left: 232, top: 96, width: 1500 }}>
          <Headlines
            items={[
              { at: 'assembled', node: <Text h="A box of cells." sub="Thousands of cells, wired together and sealed in one case." /> },
              { at: 'exploded', node: <Text h="Take it apart." sub="Cells make current. Strips carry it. A plate takes the heat away." /> },
              { at: 'plate', node: <Text h="The plate." sub="It sits under the cells, with liquid inside." /> },
              { at: 'cut', node: <Text h="Cut it open." sub="Cells stand in rows, with the plate below them." /> },
              { at: 'field', node: <Text h="The middle runs hottest." sub="Heat from the middle has the longest way out." /> },
              { at: 'flow', node: <Text h="A pump moves liquid." sub="It runs back and forth through the plate, under the cells." /> },
              { at: 'warms', node: <Text h="It warms by 3 degrees." sub="Cooler at the inlet, warmer at the outlet. Its own colour scale." /> },
              { at: 'law', node: <Text h="Q = ṁ · c · ΔT" sub="Heat per second, in watts, = liquid per second, in kg/s, × what 1 kg holds per degree × the warming." /> },
            ]}
          />
        </div>

        {/* Right strip: one legend at a time, each with its own numbers. */}
        <div className="sc-abs" style={{ left: 1560, top: 330, width: 290, display: 'grid' }}>
          <div style={{ gridArea: '1 / 1' }}><HeatLegend range={CELLS.range} ramp={CELLS.ramp} unit={CELLS.unit} label="Cells" ticks={5} height={340} at="field" until="flow" /></div>
          <div style={{ gridArea: '1 / 1' }}><HeatLegend range={COOLANT.range} ramp={COOLANT.ramp} unit={COOLANT.unit} label="Liquid, own scale" ticks={4} height={340} at="flow" /></div>
        </div>
        <div className="sc-abs" style={{ left: 1560, top: 780, width: 300 }}>
          <Reveal at="law">
            <p className="sc-small sc-num" style={{ fontWeight: 700 }}>0.1 kg/s<br />× 3 500 J/(kg·K)<br />× 3 K<br />= 1 050 W ≈ 1 kW</p>
          </Reveal>
        </div>
        <Sample at="field" until="flow">Sample data. Cells about 26 to 55 °C</Sample>
        <Sample at="flow">Sample data. Liquid 25 to 28 °C</Sample>
      </Slide>
    )
  },
})
