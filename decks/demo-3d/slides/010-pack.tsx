import { buildBatteryPack, defineSlide, FlowPath, HeatLegend, Kicker, PartLabel, Reveal, Rig, Scene, Title } from 'slidelab'
import { COOLANT, coolantRoute, L, pack, TEMPERATURE } from '../components/pack.ts'

const top = L.y.lidTop

function Heading(p: { at: string; until?: string; kicker: string; title: string }) {
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: '100%' }}>
      <Reveal at={p.at} until={p.until} from={{ y: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <Kicker>{p.kicker}</Kicker>
          <Title size="heading">{p.title}</Title>
        </div>
      </Reveal>
    </div>
  )
}

export default defineSlide({
  title: 'Inside the pack',
  steps: ['assembled', 'exploded', 'cutaway', 'temperatures', 'coolant'],
  pdf: 'all',
  master: false,
  component: () => (
    <>
      <Scene>
        <Rig rig={pack} object={() => buildBatteryPack()} state={{ assembled: 'assembled', exploded: 'exploded', cutaway: 'cutaway', temperatures: 'temperatures', coolant: 'coolant' }} />
        <PartLabel part="lid" at="exploded" until="cutaway" point={[-0.3, top, 0.1]}>Lid</PartLabel>
        <PartLabel part="seal" at="exploded" until="cutaway" point={[-L.flangeX / 2 + 0.01, L.y.flangeTop, 0.1]}>Seal</PartLabel>
        <PartLabel part="modules" at="exploded" until="cutaway" point={[-0.35, L.y.cellsTop, L.rowCentre(0)]}>Cell modules</PartLabel>
        <PartLabel part="busbars" at="exploded" until="cutaway" point={[0.1, L.y.postTop, L.rowCentre(1)]}>Busbars</PartLabel>
        <PartLabel part="electronics" at="exploded" until="cutaway" point={[L.electronicsX, L.y.floorTop + 0.09, -0.3]}>Control electronics</PartLabel>
        <PartLabel part="tray" at="exploded" until="cutaway" point={[0.2, L.y.floorTop, L.outerZ / 2]}>Tray</PartLabel>
        <PartLabel part="coolantPlate" at="exploded" until="cutaway" point={[0, 0.006, L.outerZ / 2 - 0.02]}>Cooling plate</PartLabel>
        <FlowPath path={coolantRoute} follow="coolantPlate" at="coolant" ramp={COOLANT.ramp} range={COOLANT.range} bend={0.05} count={140} />
      </Scene>
      <div style={{ position: 'absolute', left: 'var(--margin)', top: 'var(--margin)', width: 640 }}>
        <Heading at="assembled" until="exploded" kicker="Traction battery" title="Closed, it is a slab" />
        <Heading at="exploded" until="cutaway" kicker="Layer by layer" title="Eight layers, bolted into one" />
        <Heading at="cutaway" until="temperatures" kicker="Section" title="Cut through a row of modules" />
        <Heading at="temperatures" until="coolant" kicker="Cell temperature" title="The middle runs hottest" />
        <Heading at="coolant" kicker="Cooling plate" title="Coolant takes the heat out from underneath" />
      </div>
      <div style={{ position: 'absolute', right: 'var(--margin)', bottom: 'var(--margin)' }}>
        <HeatLegend range={TEMPERATURE.range} ramp={TEMPERATURE.ramp} unit={TEMPERATURE.unit} label="Cell temperature" at="temperatures" until="coolant" />
        <HeatLegend range={COOLANT.range} ramp={COOLANT.ramp} unit="°C" label="Coolant temperature" at="coolant" />
      </div>
    </>
  ),
})
