import { Columns, defineSlide, Frame, Line, Model, Plot, Points, Readout, Rule, Slider, Stack, useModel } from 'slidelab'
import { LIMIT, cooled } from '../components/pack.ts'
import { SampleNote } from '../components/Sample.tsx'

function Steady() {
  const { outputs: o } = useModel(cooled)
  return (
    <Plot
      x={{ label: 'Coolant flow', unit: 'L/min', domain: [0, 6], ticks: 6 }}
      y={{ label: 'Steady temperature', unit: '°C', domain: [20, 100], ticks: 5 }}
      title="Steady module temperature against coolant flow for the current set by the slider; more flow helps less and less"
    >
      <Rule y={LIMIT} color="danger" label={`Limit ${LIMIT} °C`} />
      <Line data={o.curve} color="accent" endDot={false} />
      <Points data={o.here} color="fg" size={14} />
    </Plot>
  )
}

export default defineSlide({
  title: 'Two inputs',
  steps: ['gentle', 'hard', 'more-water'],
  master: { section: 'Live models' },
  component: () => (
    <Frame title="More water helps less and less; the current matters more" kicker="Live model">
      <Model of={cooled} steps={{ gentle: { current: 100, flow: 1.5 }, hard: { current: 200 }, 'more-water': { flow: 4 } }}>
        <Columns cols="1:1.5" gap={5} grow align="stretch">
          <Stack gap={3} justify="between">
            <Columns cols={2} gap={4}>
              <Readout output="steady" size="large" label="Settles at" alert={(T) => T > LIMIT} />
              <Readout output="rise" size="large" label="Water warms by" />
            </Columns>
            <Slider input="current" ticks={5} danger={[150, 250]} />
            <Slider input="flow" ticks={3} />
          </Stack>
          <Steady />
        </Columns>
        <SampleNote>Surface 12 W/K and inlet water at 25 °C are invented.</SampleNote>
      </Model>
    </Frame>
  ),
})
