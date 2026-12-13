import { defineSlide, Line, Model, Nozzle, Plot, Readout, Rule, Slider, Stack, useModel } from 'slidelab'
import { nozzle, nozzleAt } from '../components/nozzle.ts'
import { TitledArea } from '../components/TitledArea.tsx'

function Picture() {
  const { inputs } = useModel(nozzle)
  return <Nozzle flow={nozzleAt(inputs.exitRatio)} title="A converging-diverging nozzle: the gas speeds up and cools as the duct narrows to the throat and then widens" />
}

function Along() {
  const { outputs: o } = useModel(nozzle)
  return (
    <Plot x={{ label: 'Along the nozzle', domain: [0, 1], ticks: 5 }} y={{ label: 'Mach number', domain: [0, 4], ticks: 2 }} title="Mach number along the nozzle: one at the throat, higher after it">
      <Rule y={1} color="muted" label="Speed of sound" labelAt="start" />
      <Line data={o.machCurve} color="accent" endDot={false} />
    </Plot>
  )
}

function Cooling() {
  const { outputs: o } = useModel(nozzle)
  return (
    <Plot x={{ label: 'Along the nozzle', domain: [0, 1], ticks: 5 }} y={{ label: 'Share of the reservoir value', domain: [0, 1], ticks: 2 }} title="Pressure and temperature along the nozzle, as shares of the reservoir values: both fall, pressure faster">
      <Line data={o.pressureCurve} color="series-1" label="Pressure" endDot={false} />
      <Line data={o.tempCurve} color="series-2" label="Temperature" endDot={false} />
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
          <div style={{ position: 'relative', flex: '1.15 1 0', minHeight: 0 }}><Picture /></div>
          <div style={{ position: 'relative', flex: '1 1 0', minHeight: 0 }}><Along /></div>
          <div style={{ position: 'relative', flex: '1 1 0', minHeight: 0 }}><Cooling /></div>
        </div>
      </Model>
    </TitledArea>
  ),
})
