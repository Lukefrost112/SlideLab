import { defineSlide, Model, RankinePlot, Readout, Slider, Stack, Turbine, useModel } from 'slidelab'
import { plant, steam } from '../components/steamplant.ts'
import { TitledArea } from '../components/TitledArea.tsx'

function Diagram() {
  const { inputs } = useModel(steam)
  return <RankinePlot cycle={plant(inputs.boilerBar, inputs.inletTemp)} ideal marker domain={{ x: [0, 10], y: [0, 600] }} show={{ dome: 'dome', cycle: 'cycle', pressure: 'cycle' }} />
}

export default defineSlide({
  title: 'Steam cycle',
  steps: ['dome', 'cycle', 'pressure'],
  master: { section: 'Power cycle' },
  notes: 'The area inside the loop on the temperature-entropy diagram is the net work per kilogram. A higher boiler pressure makes the loop taller. The dashed line is what an ideal turbine would do; the real one ends further right.',
  component: () => (
    <TitledArea title="Higher pressure, taller loop, more work" note="Water, 0.1 bar in the condenser, 85 % efficient turbine and pump" columns="minmax(0,1fr) minmax(0,1.7fr)">
      <Model of={steam} steps={{ dome: { boilerBar: 30 }, cycle: { boilerBar: 30 }, pressure: { boilerBar: 90 } }}>
        <Stack gap={3}>
          <Readout output="efficiency" size="large" label="Heat turned into work" decimals={1} />
          <Readout output="wet" size="medium" label="Water in the exhaust steam" decimals={0} />
          <div style={{ position: 'relative', height: 230 }}><Turbine title="A steam turbine, cut open" /></div>
          <Slider input="boilerBar" ticks={false} />
        </Stack>
        <div style={{ position: 'relative', minHeight: 0 }}><Diagram /></div>
      </Model>
    </TitledArea>
  ),
})
