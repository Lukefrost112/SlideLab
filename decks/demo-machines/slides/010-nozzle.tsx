import { buildNozzle, nozzleRadius, defineSlide, FlowPath, HeatLegend, Kicker, nozzleStreamlines, PartLabel, Rig, Scene, Title, useStep } from 'slidelab'
import { CurveStrip } from '../components/CurveStrip.tsx'
import { axisPx, FRAME, LENGTH, MACH, nozzle, STATIONS, T_RANGE, THROAT_U } from '../components/nozzle.ts'

const CAPTION = {
  whole: 'Air goes in at the left through a flange and out at the right.',
  cut: 'Inside, the passage narrows to a throat and then opens again.',
  flow: 'The air speeds up all the way, passing the speed of sound in the throat.',
  field: 'As it speeds up it cools: its heat turns into motion.',
} as const

function Caption() {
  const step = useStep()
  return <div style={{ fontFamily: 'var(--font-sans)', fontSize: 30, lineHeight: 1.3, color: 'var(--color-fg)' }}>{CAPTION[step.id as keyof typeof CAPTION]}</div>
}

const px = axisPx()
const lines = nozzleStreamlines()
const v0 = STATIONS[0]!.velocity
const relSpeed = (u: number) => STATIONS[Math.round(u * (STATIONS.length - 1))]!.velocity / v0
const speed = STATIONS.map((s) => s.velocity), pressure = STATIONS.map((s) => s.p / 1000), temperature = STATIONS.map((s) => s.t)
const r = (v: number) => Math.round(v).toLocaleString('en-US')

export default defineSlide({
  title: 'Nozzle',
  steps: ['whole', 'cut', 'flow', 'field'],
  pdf: 'all',
  master: false,
  component: () => (
    <>
      <Scene frame={FRAME}>
        <Rig rig={nozzle} object={() => buildNozzle()} state={{ whole: 'whole', cut: 'cut', flow: 'flow', field: 'field' }} />
        {lines.map((path, i) => <FlowPath key={i} path={path} bend={0.02} kind="particles" count={46} radius={0.0042} seed={i + 1} rate={0.1} speed={relSpeed} ramp={['var(--series-1)', 'var(--series-1)']} at="flow" until="field" />)}
        <PartLabel part="outletFlange" at="whole" until="cut" side="right">Flange</PartLabel>
        <PartLabel part="taps" at="whole" until="cut" side="right" point={[LENGTH - 0.05, nozzleRadius(LENGTH - 0.05) + 0.03, 0]}>Pressure tap</PartLabel>
      </Scene>
      <div style={{ position: 'absolute', left: 'var(--margin)', top: 'var(--margin)', width: 500, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Kicker>Nozzle</Kicker>
        <Title size="heading">A narrow throat turns pressure into speed</Title>
        <Caption />
      </div>
      <CurveStrip
        at="flow" x0={px.x0} x1={px.x1} top={700} tagsTop={606} rowHeight={88} note="Sample data: air from rest at 600 K and 500 kPa"
        marks={[{ u: 0, text: 'Inlet', sub: `Mach ${MACH.inlet.toFixed(1)}` }, { u: THROAT_U, text: 'Throat', sub: 'Mach 1' }, { u: 1, text: 'Outlet', sub: `Mach ${MACH.exit.toFixed(0)}` }]}
        rows={[
          { name: 'Speed', values: speed, range: `${r(speed[0]!)} to ${r(speed.at(-1)!)} m/s`, colour: 'var(--series-1)' },
          { name: 'Pressure', values: pressure, range: `${r(pressure[0]!)} to ${r(pressure.at(-1)!)} kPa`, colour: 'var(--series-2)' },
          { name: 'Temperature', values: temperature, range: `${r(temperature[0]!)} to ${r(temperature.at(-1)!)} K`, colour: 'var(--series-3)' },
        ]}
      />
      <div style={{ position: 'absolute', right: 'var(--margin)', top: 150 }}>
        <HeatLegend range={T_RANGE} ramp="thermal" unit="K" label="Temperature" height={300} at="field" />
      </div>
    </>
  ),
})
