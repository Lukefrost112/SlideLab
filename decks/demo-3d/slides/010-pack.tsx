import { buildBatteryPack, defineSlide, FlowPath, HeatLegend, Kicker, PartLabel, Reveal, Rig, Scene, Title } from 'slidelab'
import { COOLANT, coolantRadius, coolantRoute, pack, TEMPERATURE } from '../components/pack.ts'

function Heading(p: { at: string; until?: string; kicker: string; title: string }) {
  return (
    <Reveal at={p.at} until={p.until} from={{ y: 12 }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: '100%', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Kicker>{p.kicker}</Kicker>
        <Title size="heading">{p.title}</Title>
      </div>
    </Reveal>
  )
}

export default defineSlide({
  title: 'Inside the pack',
  steps: ['assembled', 'exploded', 'cutaway', 'detail', 'temperatures', 'coolant'],
  pdf: 'all',
  master: false,
  component: () => (
    <>
      {/* The left third of the stage is for the text; the model and its labels stay in the rest. */}
      <Scene frame={{ left: 0.33 }}>
        <Rig rig={pack} object={() => buildBatteryPack()} state={{ assembled: 'assembled', exploded: 'exploded', cutaway: 'cutaway', detail: 'detail', temperatures: 'temperatures', coolant: 'coolant' }} />
        <PartLabel part="lid" at="exploded" until="cutaway">Lid</PartLabel>
        <PartLabel part="seal" at="exploded" until="cutaway">Seal</PartLabel>
        <PartLabel part="modules" at="exploded" until="cutaway">Cell modules</PartLabel>
        <PartLabel part="busbars" at="exploded" until="cutaway">Busbars</PartLabel>
        <PartLabel part="electronics" at="exploded" until="cutaway">Control electronics</PartLabel>
        <PartLabel part="tray" at="exploded" until="cutaway">Tray</PartLabel>
        <PartLabel part="coolantPlate" at="exploded" until="cutaway">Cooling plate</PartLabel>
        <PartLabel part="cans" at="detail" until="temperatures">Steel can</PartLabel>
        <PartLabel part="windings" at="detail" until="temperatures">Electrode winding</PartLabel>
        <PartLabel part="pads" at="detail" until="temperatures">Thermal pad</PartLabel>
        <PartLabel part="coolantPlate" at="detail" until="temperatures">Cooling plate</PartLabel>
        <FlowPath path={coolantRoute} follow="coolantPlate" at="coolant" ramp={COOLANT.ramp} range={COOLANT.range} bend={0.012} radius={coolantRadius} count={220} />
      </Scene>
      <div style={{ position: 'absolute', left: 'var(--margin)', top: 'var(--margin)', width: 520 }}>
        <Heading at="assembled" until="exploded" kicker="Traction battery" title="Closed, it is a slab" />
        <Heading at="exploded" until="cutaway" kicker="Layer by layer" title="Eight layers, bolted into one" />
        <Heading at="cutaway" until="detail" kicker="Section" title="Cut through a row of modules" />
        <Heading at="detail" until="temperatures" kicker="Section, close up" title="Every cell sits on a cooled plate" />
        <Heading at="temperatures" until="coolant" kicker="Cell temperature" title="The middle runs hottest" />
        <Heading at="coolant" kicker="Cooling plate" title="Coolant takes the heat out from underneath" />
      </div>
      <div style={{ position: 'absolute', left: 'var(--margin)', bottom: 'var(--margin)' }}>
        <HeatLegend range={TEMPERATURE.range} ramp={TEMPERATURE.ramp} unit={TEMPERATURE.unit} label="Cell temperature" at="temperatures" until="coolant" />
        <HeatLegend range={COOLANT.range} ramp={COOLANT.ramp} unit="°C" label="Coolant temperature" at="coolant" />
      </div>
    </>
  ),
})
