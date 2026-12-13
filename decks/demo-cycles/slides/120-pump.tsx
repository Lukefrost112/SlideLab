import { defineSlide, Model, PumpCurve, Readout, Slider, Stack, useModel } from 'slidelab'
import { pumpcool } from '../components/pumpcool.ts'
import { TitledArea } from '../components/TitledArea.tsx'

function Curves() {
  const { inputs } = useModel(pumpcool)
  return <PumpCurve flow={inputs.flow} widthMm={inputs.widthMm} doubled domain={{ x: [0, 40], y: [0, 80] }} />
}

export default defineSlide({
  title: 'Pump power',
  steps: ['wide', 'narrow'],
  master: { section: 'Vehicle' },
  notes: 'The drop in a turbulent channel goes with the square of the flow. The pump power is flow times drop over efficiency, so it goes with the cube: twice the flow, eight times the power. The shaded rectangle is flow times drop, and the dashed one is the same at twice the flow. A narrower channel makes the drop larger at every flow.',
  component: () => (
    <TitledArea title="Twice the flow costs eight times the power" note="Small coolant pump, 45 % efficient. Narrow step: 7 mm channel instead of 10" columns="minmax(0,1fr) minmax(0,1.6fr)">
      <Model of={pumpcool} steps={{ wide: { widthMm: 10 }, narrow: { widthMm: 7 } }}>
        <Stack gap={4}>
          <Readout output="power" size="large" label="Pump power = flow x drop / efficiency" decimals={1} />
          <Readout output="drop" size="medium" label="Pressure drop" decimals={0} />
          <Readout output="powerDouble" size="medium" label="Pump power at twice the flow" decimals={0} />
          <Slider input="flow" ticks={false} />
        </Stack>
        <div style={{ position: 'relative', minHeight: 0 }}><Curves /></div>
      </Model>
    </TitledArea>
  ),
})
