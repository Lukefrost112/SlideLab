import { defineSlide, Line, Model, Nozzle, Plot, Readout, Rule, Slider, Stack, useModel } from 'slidelab'
import { nozzle, nozzleAt } from '../components/nozzle.ts'
import { TitledArea } from '../components/TitledArea.tsx'

function Picture() {
  const { inputs } = useModel(nozzle)
  return <Nozzle flow={nozzleAt(inputs.exitRatio)} title="A converging-diverging nozzle: the gas speeds up and cools as the duct narrows to the throat and then widens" />
}

const alongX = { label: 'Inlet to exit', domain: [0, 1] as [number, number], ticks: 2, format: (v: number) => (v === 0.5 ? 'middle' : '') }

function Along() {
  const { outputs: o } = useModel(nozzle)
  return (
    <Plot x={alongX} y={{ label: 'Mach number', domain: [0, 4], ticks: 2 }} title="Mach number along the nozzle: one at the throat, higher after it">
      <Rule y={1} color="muted" />
      <Line data={o.machCurve} color="accent" endDot={false} />
    </Plot>
  )
}

function Pressure() {
  const { outputs: o } = useModel(nozzle)
  return (
    <Plot x={alongX} y={{ label: 'Pressure  p/p0', domain: [0, 1], ticks: 2 }} title="Pressure along the nozzle as a share of the reservoir pressure: it falls all the way">
      <Line data={o.pressureCurve} color="series-1" endDot={false} />
    </Plot>
  )
}

function Temperature() {
  const { outputs: o } = useModel(nozzle)
  return (
    <Plot x={alongX} y={{ label: 'Temperature  T/T0', domain: [0, 1], ticks: 2 }} title="Temperature along the nozzle as a share of the reservoir temperature: it falls, less than the pressure">
      <Line data={o.tempCurve} color="series-2" endDot={false} />
    </Plot>
  )
}

export default defineSlide({
  title: 'Nozzle',
  steps: ['mach2', 'wide'],
  master: { section: 'Machines' },
  notes: 'Gas speeds up as the duct narrows to the throat, reaches the speed of sound there, and keeps speeding up as the duct widens. It cools as it speeds up: energy is conserved. Sample: air, 500 kPa and 600 K in the reservoir.',
  component: () => (
    <TitledArea title="Faster means colder" note="Air, 500 kPa and 600 K in the reservoir" columns="minmax(0,1fr) minmax(0,2fr)">
      <Model of={nozzle} steps={{ mach2: { exitRatio: 1.6875 }, wide: { exitRatio: 4 } }}>
        <Stack gap={3}>
          <Readout output="mach" size="hero" label="Exit Mach number" decimals={2} />
          <Readout output="speed" size="medium" label="Exit speed" decimals={0} />
          <Readout output="exitT" size="medium" label="Exit temperature" decimals={0} />
          <Slider input="exitRatio" ticks={false} />
        </Stack>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
          <div style={{ position: 'relative', flex: '1.2 1 0', minHeight: 0 }}><Picture /></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gridTemplateRows: 'minmax(0,1fr)', gap: 16, flex: '1 1 0', minHeight: 0 }}>
            <div style={{ position: 'relative' }}><Along /></div>
            <div style={{ position: 'relative' }}><Pressure /></div>
            <div style={{ position: 'relative' }}><Temperature /></div>
          </div>
        </div>
      </Model>
    </TitledArea>
  ),
})
