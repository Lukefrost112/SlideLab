import { Columns, Heatmap, Kicker, Reveal, Slide, Stack, Stat, Title } from 'slidelab'
import { Sample } from './Sample.tsx'

// Capacity lost (percent) by temperature and cycles: sample numbers from a formula, 100 - rate(T) x sqrt(cycles / 100) x 5.
const TEMPS = [10, 25, 40, 55]
const RATE = [0.55, 0.4, 0.75, 1.5]
const CYCLES = [100, 200, 300, 400, 500, 600, 700, 800]
const lost = (r: number, c: number) => Math.round(r * Math.sqrt(c) * 10) / 10
const VALUES = RATE.map((r) => CYCLES.map((c) => lost(r, c)))
const WORST = VALUES[3]![7]!

export function HeatmapDemo() {
  return (
    <Slide>
      <Columns cols="2.3:1" gap={5} grow align="stretch">
        <Heatmap
          title="Capacity lost, by temperature and number of cycles"
          rows={TEMPS.map((t) => `${t} °C`)}
          cols={CYCLES.map(String)}
          values={VALUES}
          unit="% capacity lost"
          colTitle="Charge cycles"
          rowAt={['cool', 'cool', 'warm', 'hot']}
          highlight={{ cool: [], hot: [[3, 7]] }}
        />
        <Stack gap={4} justify="between">
          <Stack gap={3}>
            <Kicker>Ageing</Kicker>
            <Title size="heading">Heat is the fast way to wear a cell out</Title>
          </Stack>
          <Stack gap={2}>
            <Reveal at="hot" from={{ y: 20 }}>
              <Stat value={WORST} decimals={1} unit="% lost" size={150} label="at 55 °C after 800 cycles" at="hot" />
            </Reveal>
            <Sample>invented numbers</Sample>
          </Stack>
        </Stack>
      </Columns>
    </Slide>
  )
}
