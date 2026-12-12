import { defineSlide, Model, PropertyPlot, Readout, Slider, Slide, Stack, Title, useModel } from 'slidelab'
import { carCycle, heating } from '../components/heatpump.ts'
import { SampleNote } from '../components/Sample.tsx'

function Diagram() {
  const { inputs } = useModel(heating)
  const cycle = carCycle(inputs.outdoor)
  return <PropertyPlot cycle={cycle} domain={{ x: [150, 500], y: [0.5, 20] }} marker ideal />
}

export default defineSlide({
  title: 'COP against the weather',
  steps: ['mild', 'cold'],
  master: { section: 'Heat pump' },
  notes: 'Drag the outdoor temperature. The evaporator pressure drops, the compressor has more to do, and the COP falls. An electric heater is always 1.',
  component: () => (
    <Slide bleed>
      <Model of={heating} steps={{ mild: { outdoor: 10 }, cold: { outdoor: -15 } }}>
        <div style={{ position: 'absolute', inset: '130px 112px 100px', display: 'grid', gridTemplateColumns: '1fr 1.7fr', gap: 56 }}>
          <Stack gap={4} justify="between">
            <Title size="heading">Colder outside, harder work</Title>
            <Readout output="cop" size="hero" label="Heat per unit of electricity" decimals={1} />
            <Readout output="power" size="medium" label="Electricity for 3 kW of heat" scale={1 / 1000} unit="kW" decimals={1} />
            <Slider input="outdoor" ticks={5} />
            <SampleNote>R1234yf, 50 °C condensing. Efficiency invented.</SampleNote>
          </Stack>
          <div style={{ position: 'relative' }}><Diagram /></div>
        </div>
      </Model>
    </Slide>
  ),
})
