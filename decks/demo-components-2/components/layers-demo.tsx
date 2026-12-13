import { Columns, Kicker, LayerStack, Reveal, Slide, Stack, Stat, Title } from 'slidelab'
import { Sample } from './Sample.tsx'

// A wall, inside to outside. Conductivity in W/(m K), typical textbook values (sample data).
const WALL = [
  { name: 'Plaster', mm: 15, k: 0.7 },
  { name: 'Brick', mm: 215, k: 0.77 },
  { name: 'Mineral wool', mm: 100, k: 0.04 },
  { name: 'Cladding', mm: 20, k: 0.8 },
]
const T_IN = 20, T_OUT = -5
// Steady state: the same heat flow through every layer, so the drop across a layer is its share of the total resistance.
const R = WALL.map((l) => l.mm / 1000 / l.k)
const R_TOTAL = R.reduce((a, b) => a + b, 0)
const TEMPS = R.reduce<number[]>((acc, r) => [...acc, acc.at(-1)! - ((T_IN - T_OUT) * r) / R_TOTAL], [T_IN]).map((t) => Math.round(t * 10) / 10)
const WOOL_SHARE = Math.round((R[2]! / R_TOTAL) * 100)

export function LayersDemo() {
  return (
    <Slide>
    <Columns cols="1:3.2" gap={4} grow align="stretch">
      <Stack gap={4} justify="between">
        <Stack gap={3}>
          <Kicker>Cross-section of a wall</Kicker>
          <Title size="heading">Where does the cold stop?</Title>
        </Stack>
        <Stack gap={2}>
          <Reveal at="wool" from={{ y: 24 }}>
            <Stat value={WOOL_SHARE} unit="%" size={150} label="of the drop is in the wool" at="wool" />
          </Reveal>
          <Sample>invented wall</Sample>
        </Stack>
      </Stack>
      <LayerStack
        unit="mm"
        title="Wall layers from inside to outside with the temperature at each boundary"
        layers={[
          { name: 'Plaster', thickness: 15, note: 'inside face' },
          { name: 'Brick', thickness: 215, note: 'carries the load', color: 'series-4' },
          { name: 'Mineral wool', thickness: 100, note: 'traps still air', color: 'accent' },
          { name: 'Cladding', thickness: 20, note: 'sheds rain' },
        ]}
        toScale
        curve={{ label: 'Temperature', unit: '°C', values: TEMPS, at: 'curve' }}
        focus={{ layers: [0, 1, 2, 3], wool: 2 }}
      />
    </Columns>
    </Slide>
  )
}
