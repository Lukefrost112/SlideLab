import { buildBatteryPack, defineSlide, FlowPath, HeatLegend, Kicker, PartLabel, Rig, Scene, Title, titleDelay, useMotion, useStep, useStepValue } from 'slidelab'
import { COOLANT, coolantFlat, coolantRadius, coolantRoute, detailPoints, pack, TEMPERATURE } from '../components/pack.ts'

/** A heading that waits for the one before it to be gone: the old text leaves quickly, the new text comes in while the camera is under way. */
function Heading(p: { at: string; until?: string; kicker: string; title: string }) {
  const step = useStep()
  const on = step.reached(p.at) && !(p.until && step.reached(p.until)) ? 1 : 0
  const shown = useMotion(useStepValue({ [step.id]: on }, { duration: on ? 0.6 : 0.16, get delay() { return on ? titleDelay() : 0 } }))
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: '100%', display: 'flex', flexDirection: 'column', gap: 20, opacity: shown, transform: `translateY(${12 * (1 - shown)}px)`, visibility: shown === 0 ? 'hidden' : undefined }}>
      <Kicker>{p.kicker}</Kicker>
      <Title size="heading">{p.title}</Title>
    </div>
  )
}

/** What the pointer tip says when a part is hovered. */
const NAMES = { electronics: 'Control electronics', coolantPlate: 'Cooling plate', modules: 'Cell module', cans: 'Steel can', windings: 'Electrode winding', pads: 'Thermal pad', sidePlates: 'Side plate', strips: 'Nickel strip', holders: 'Cell holder', crossMembers: 'Cross member', plateTop: 'Plate top sheet', ventValve: 'Vent valve', servicePlug: 'Service plug', coolantPorts: 'Coolant port' }

export default defineSlide({
  title: 'Inside the pack',
  steps: ['assembled', 'exploded', 'cutaway', 'detail', 'temperatures', 'coolant'],
  pdf: 'all',
  master: false,
  component: () => (
    <>
      {/* The left of the stage is for the text and the right for the labels; the model stays in between. */}
      <Scene frame={{ left: 0.3, right: 0.24 }}>
        <Rig rig={pack} names={NAMES} object={() => buildBatteryPack()} state={{ assembled: 'assembled', exploded: 'exploded', cutaway: 'cutaway', detail: 'detail', temperatures: 'temperatures', coolant: 'coolant' }} />
        <PartLabel part="lid" at="exploded" until="cutaway" side="right">Lid</PartLabel>
        <PartLabel part="seal" at="exploded" until="cutaway" side="right">Seal</PartLabel>
        <PartLabel part="modules" at="exploded" until="cutaway" side="right">Cell modules</PartLabel>
        <PartLabel part="busbars" at="exploded" until="cutaway" side="right">Busbars</PartLabel>
        <PartLabel part="electronics" at="exploded" until="cutaway" side="right">Control electronics</PartLabel>
        <PartLabel part="tray" at="exploded" until="cutaway" side="right">Tray</PartLabel>
        <PartLabel part="coolantPlate" at="exploded" until="cutaway" side="right">Cooling plate</PartLabel>
        <PartLabel part="cans" at="detail" until="temperatures" side="left" point={detailPoints.can}>Steel can</PartLabel>
        <PartLabel part="windings" at="detail" until="temperatures" side="left" point={detailPoints.winding}>Electrode winding</PartLabel>
        <PartLabel part="pads" at="detail" until="temperatures" side="left" point={detailPoints.pad}>Thermal pad</PartLabel>
        <PartLabel part="coolantPlate" at="detail" until="temperatures" side="left" point={detailPoints.plate}>Cooling plate</PartLabel>
        <FlowPath path={coolantRoute} follow="coolantPlate" at="coolant" ramp={COOLANT.ramp} range={COOLANT.range} bend={0.012} radius={coolantRadius} flat={coolantFlat} count={260} />
      </Scene>
      <div style={{ position: 'absolute', left: 'var(--margin)', top: 'var(--margin)', width: 520 }}>
        <Heading at="assembled" until="exploded" kicker="Traction battery" title="Closed, it is a slab" />
        <Heading at="exploded" until="cutaway" kicker="Layer by layer" title="Eight layers, bolted into one" />
        <Heading at="cutaway" until="detail" kicker="Section" title="Cut through a row of modules" />
        <Heading at="detail" until="temperatures" kicker="Section, close up" title="Every cell sits on a cooled plate" />
        <Heading at="temperatures" until="coolant" kicker="Cell temperature" title="The middle runs hottest" />
        <Heading at="coolant" kicker="Cooling plate" title="Coolant takes the heat out from underneath" />
      </div>
      {/* Both legends share one place: a hidden one still takes room, so they are stacked in one grid cell. */}
      <div style={{ position: 'absolute', left: 'var(--margin)', bottom: 'var(--margin)', display: 'grid' }}>
        <div style={{ gridArea: '1 / 1' }}><HeatLegend range={TEMPERATURE.range} ramp={TEMPERATURE.ramp} unit={TEMPERATURE.unit} label="Cell temperature" height={300} at="temperatures" until="coolant" /></div>
        <div style={{ gridArea: '1 / 1' }}><HeatLegend range={COOLANT.range} ramp={COOLANT.ramp} unit="°C" label="Coolant temperature" height={300} at="coolant" /></div>
      </div>
    </>
  ),
})
