import { Frame, Scatter, Stack } from 'slidelab'
import { Sample } from './Sample.tsx'

// Sample cells: cost per kilowatt-hour against energy per kilogram. Made from formulas with a fixed wobble, so every render is identical.
const group = (n: number, x0: number, dx: number, y0: number, slope: number, wobble: number, seed: number): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const x = x0 + i * dx
    return [x, Math.round(y0 + slope * (x - x0) + wobble * Math.sin(i * 2.3 + seed))]
  })

const A = group(8, 70, 8, 130, 1.3, 9, 0)
const B = group(8, 140, 7, 212, 0.6, 8, 1.5)
const C = group(7, 205, 7, 250, 0.08, 7, 3)

export function ScatterDemo() {
  return (
    <Frame title="Diminishing returns" tone="dark">
      <Stack gap={2} grow>
        <Scatter
          title="Sample cells in three families: cost per kilowatt-hour against energy per kilogram"
          x={{ label: 'Cost', unit: '$ per kWh', domain: [60, 260], ticks: 5 }}
          y={{ label: 'Energy', unit: 'Wh per kg', domain: [100, 300], ticks: 4 }}
          series={[
            { label: 'Family A', data: A, at: 'a', trend: true },
            { label: 'Family B', data: B, at: 'b', trend: true },
            { label: 'Family C', data: C, at: 'c' },
          ]}
        />
        <Sample>invented cells</Sample>
      </Stack>
    </Frame>
  )
}
