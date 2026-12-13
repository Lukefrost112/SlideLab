import { buildCar, defineSlide, FlowPath, HeatLegend, Kicker, PartLabel, Reveal, Rig, Scene, Title, useStep, COOLANT_PATH } from 'slidelab'
import { FRAME, T_RANGE, car, coolantAt } from '../components/car.ts'

const CAPTION = {
  whole: 'From the outside, an electric car looks like any other car.',
  xray: 'Underneath: a battery in the floor, a motor on the rear axle, a cooling system at the front.',
  cooling: 'One coolant loop carries heat from the inverter, motor and battery out to the radiator.',
  pack: 'The battery is ten modules of cells, laid flat under the seats.',
  lift: 'Take the body away and what is left is a rolling skateboard.',
} as const

function Caption() {
  const step = useStep()
  return <div style={{ fontFamily: 'var(--font-sans)', fontSize: 30, lineHeight: 1.3, color: 'var(--color-fg)' }}>{CAPTION[step.id as keyof typeof CAPTION]}</div>
}

export default defineSlide({
  title: 'Car',
  steps: ['whole', 'xray', 'cooling', 'pack', 'lift'],
  pdf: 'all',
  master: false,
  component: () => (
    <>
      <Scene frame={FRAME}>
        <Rig rig={car} object={() => buildCar()} state={{ whole: 'whole', xray: 'xray', cooling: 'cooling', pack: 'pack', lift: 'lift' }} />
        {[0, 1, 2].map((k) => (
          <FlowPath key={k} path={COOLANT_PATH} bend={0.06} kind="particles" count={60} radius={0.042} seed={k + 1} rate={0.16} ramp="thermal" range={T_RANGE} value={coolantAt} at="cooling" until="pack" />
        ))}
        <PartLabel part="pack" at="xray" until="cooling" side="right">Battery pack</PartLabel>
        <PartLabel part="driveUnit" at="xray" until="cooling" side="right">Motor and inverter</PartLabel>
        <PartLabel part="radiator" at="xray" until="cooling" side="right">Radiator</PartLabel>
        <PartLabel part="heatPump" at="xray" until="cooling" side="right">Heat pump</PartLabel>
        <PartLabel part="radiator" at="cooling" until="pack" side="right">Radiator</PartLabel>
        <PartLabel part="motor" at="cooling" until="pack" side="right">Motor</PartLabel>
        <PartLabel part="modules" at="pack" until="lift" side="right">Module</PartLabel>
        <PartLabel part="packTray" at="pack" until="lift" side="right">Tray</PartLabel>
        <PartLabel part="pack" at="lift" side="right">Battery pack</PartLabel>
        <PartLabel part="driveUnit" at="lift" side="right">Drive unit</PartLabel>
      </Scene>
      <div style={{ position: 'absolute', left: 'var(--margin)', top: 'var(--margin)', width: 520, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Kicker>Electric car</Kicker>
        <Title size="heading">A battery on wheels, kept cool</Title>
        <Caption />
      </div>
      <div style={{ position: 'absolute', left: 'var(--margin)', bottom: 'var(--margin)', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <HeatLegend range={T_RANGE} ramp="thermal" unit="K" label="Coolant temperature" height={200} at="cooling" until="pack" />
        <Reveal at="cooling" until="pack">
          <div style={{ fontFamily: 'var(--font-label)', fontSize: 26, lineHeight: 1.2, color: 'var(--color-muted)', width: 480 }}>
            Sample data: coolant between 306 K and 331 K
          </div>
        </Reveal>
      </div>
    </>
  ),
})
