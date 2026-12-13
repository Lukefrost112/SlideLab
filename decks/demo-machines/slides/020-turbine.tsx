import { buildTurbine, defineSlide, FlowPath, HeatLegend, Kicker, PartLabel, Reveal, Rig, Scene, Title, useStep } from 'slidelab'
import { FLOW, FRAME, GAS, STAGE_TEMPS, T_RANGE, turbine } from '../components/turbine.ts'

const CAPTION = {
  whole: 'Gas flows through the casing from the left, past three stages, and out at the right.',
  apart: 'Casings lift off. Inside, fixed vane rings alternate with discs of moving blades on one shaft.',
  cut: 'With the casing halved: each stage is a vane ring, then a rotor disc.',
  running: 'The vanes stand still and aim the gas. It pushes the blades round (arrow) and cools as it gives up energy.',
} as const

function Caption() {
  const step = useStep()
  return <div style={{ fontFamily: 'var(--font-sans)', fontSize: 30, lineHeight: 1.3, color: 'var(--color-fg)' }}>{CAPTION[step.id as keyof typeof CAPTION]}</div>
}

const x0 = FLOW.x0, x1 = FLOW.x1
const temperatureAt = (u: number) => FLOW.temperature(x0 + u * (x1 - x0))

export default defineSlide({
  title: 'Turbine',
  steps: ['whole', 'apart', 'cut', 'running'],
  pdf: 'all',
  master: false,
  component: () => (
    <>
      <Scene frame={FRAME}>
        <Rig rig={turbine} object={() => buildTurbine()} state={{ whole: 'whole', apart: 'apart', cut: 'cut', running: 'running' }} />
        {FLOW.paths.map((path, i) => (
          <FlowPath key={i} path={path} bend={0.03} kind="particles" count={52} radius={0.013} seed={i + 1} rate={0.25} ramp="thermal" range={T_RANGE} value={temperatureAt} at="running" />
        ))}
        <PartLabel part="casingOut" at="whole" until="apart" side="right">Exhaust</PartLabel>
        <PartLabel part="casing.3" at="whole" until="apart" side="right">Casing</PartLabel>
        <PartLabel part="bearings" at="whole" until="apart" side="right">Bearing</PartLabel>
        <PartLabel part="casing.2" at="apart" until="cut" side="right">Casing</PartLabel>
        <PartLabel part="stators.2" at="apart" until="cut" side="right">Stator</PartLabel>
        <PartLabel part="rotors.2" at="apart" until="cut" side="right">Rotor</PartLabel>
        <PartLabel part="stators.1" at="cut" until="running" side="right">Stator vanes</PartLabel>
        <PartLabel part="rotors.1" at="cut" until="running" side="right">Rotor blades</PartLabel>
      </Scene>
      <div style={{ position: 'absolute', left: 'var(--margin)', top: 'var(--margin)', width: 520, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Kicker>Turbine</Kicker>
        <Title size="heading">Fixed vanes aim the gas, moving blades take its push</Title>
        <Caption />
      </div>
      <div style={{ position: 'absolute', left: 'var(--margin)', bottom: 'var(--margin)', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <HeatLegend range={T_RANGE} ramp="thermal" unit="K" label="Gas temperature" height={200} at="running" />
        <Reveal at="running">
          <div style={{ fontFamily: 'var(--font-label)', fontSize: 26, lineHeight: 1.2, color: 'var(--color-muted)', width: 480 }}>
            Sample data: {GAS.t0} K in, {Math.round(STAGE_TEMPS.at(-1)!)} K out, pressure ratio 1.6 per stage
          </div>
        </Reveal>
      </div>
    </>
  ),
})
