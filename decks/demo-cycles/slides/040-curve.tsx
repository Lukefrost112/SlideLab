import { Columns, defineSlide, Frame, Line, Model, Plot, Points, Readout, Rule, Slider, Stack, useModel } from 'slidelab'
import { heating } from '../components/heatpump.ts'
import { SampleNote } from '../components/Sample.tsx'

function Curve() {
  const { outputs } = useModel(heating)
  return (
    <Plot
      x={{ label: 'Outdoor temperature', unit: '°C', domain: [-24, 20], ticks: 8 }}
      y={{ label: 'COP', domain: [0, 6], ticks: 6 }}
      title="Coefficient of performance of the heat pump against outdoor temperature, always above the electric heater's value of one"
    >
      <Rule y={1} color="muted" label="Electric heater" labelAt="start" />
      <Line data={outputs.curve} color="accent" endDot={false} />
      <Points data={outputs.here} color="fg" size={14} />
    </Plot>
  )
}

export default defineSlide({
  title: 'COP curve',
  steps: ['mild', 'cold'],
  master: { section: 'Heat pump' },
  component: () => (
    <Frame title="Still more heat than a heater">
      <Model of={heating} steps={{ mild: { outdoor: 10 }, cold: { outdoor: -15 } }}>
        <Columns cols="1:1.9" gap={5} grow align="stretch">
          <Stack gap={4} justify="between">
            <Readout output="cop" size="hero" label="COP" decimals={1} />
            <Slider input="outdoor" ticks={5} />
          </Stack>
          <Stack gap={3} grow>
            <Curve />
            <SampleNote>Fluid data from CoolProp; compressor efficiency invented.</SampleNote>
          </Stack>
        </Columns>
      </Model>
    </Frame>
  ),
})
