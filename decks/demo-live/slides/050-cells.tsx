import { Columns, defineSlide, Frame, HeatCells, Model, Readout, Slider, Stack, useModel } from 'slidelab'
import { LIMIT, channel } from '../components/pack.ts'
import { SampleNote } from '../components/Sample.tsx'

function Row() {
  const { outputs } = useModel(channel)
  return <HeatCells values={outputs.cells.map(([, T]) => T)} domain={[25, 65]} limit={LIMIT} label="Temperature of twelve cells along the cooling channel, water flowing from left to right" />
}

export default defineSlide({
  title: 'A row of cells',
  steps: ['light', 'heavy', 'limit'],
  master: { section: 'Live models' },
  component: () => (
    <Frame title="Along the cooling channel the last cells run hottest" kicker="Live model">
      <Model of={channel} steps={{ light: { current: 100 }, heavy: { current: 200 }, limit: { current: 250 } }}>
        <Stack gap={5} grow justify="center">
          <Columns cols="1.6:1" gap={5} align="end">
            <Slider input="current" ticks={5} danger={[190, 250]} />
            <Columns cols={2} gap={4}>
              <Readout output="hottest" size="large" label="Hottest cell" alert={(T) => T >= LIMIT} />
              <Readout output="spread" size="large" label="Spread" />
            </Columns>
          </Columns>
          <Row />
        </Stack>
        <SampleNote>Water enters at 25 °C, 0.5 L/min. All values are invented.</SampleNote>
      </Model>
    </Frame>
  ),
})
