import { Columns, defineSlide, Frame, Line, Model, Note, Plot, Readout, Rule, Slider, Stack, useModel } from 'slidelab'
import { heating, LIMIT } from '../components/pack.ts'
import { SampleNote } from '../components/Sample.tsx'

function Curve() {
  const { outputs } = useModel(heating)
  const at = outputs.reach === null ? null : outputs.reach / 60
  return (
    <Plot
      x={{ label: 'Time', unit: 'min', domain: [0, 60], ticks: 6 }}
      y={{ label: 'Module temperature', unit: '°C', domain: [20, 100], ticks: 5 }}
      title="Temperature of the module against time for the current set by the slider, with the limit as a line"
    >
      <Rule y={LIMIT} color="danger" label={`Limit ${LIMIT} °C`} />
      <Line data={outputs.curve} color="accent" endDot={false} />
      {at !== null && at < 60 && <Note x={at} y={LIMIT} dx={at > 40 ? -40 : 40} dy={-90}>{`${at.toFixed(1)} min`}</Note>}
    </Plot>
  )
}

export default defineSlide({
  title: 'Temperature against time',
  steps: ['safe', 'hot'],
  master: { section: 'Live models' },
  component: () => (
    <Frame title="More current, an earlier limit">
      <Model of={heating} steps={{ safe: { current: 100 }, hot: { current: 200 } }}>
        <Columns cols="1:1.9" gap={5} grow align="stretch">
          <Stack gap={4} justify="between">
            <Readout output="reach" scale={1 / 60} unit="min" none="never" size="large" label={`Reaches ${LIMIT} \u00b0C after`} alert={(m) => m < 60} />
            <Slider input="current" ticks={5} danger={[150, 250]} />
          </Stack>
          <Stack gap={3} grow>
            <Curve />
            <SampleNote>Module and cooling values are invented.</SampleNote>
          </Stack>
        </Columns>
      </Model>
    </Frame>
  ),
})
