import { Columns, Kicker, LayerStack, Reveal, Slide, Stack, Stat, Title } from 'slidelab'
import { Sample } from './Sample.tsx'

// From the cell's can to the coolant side of a cold plate. Conductivity in W/(m K), typical values (sample data).
const PATH = [
  { name: 'Cell can', mm: 1, k: 200 },
  { name: 'Plastic film', mm: 0.1, k: 0.2 },
  { name: 'Thermal pad', mm: 2, k: 2 },
  { name: 'Cold plate', mm: 4, k: 200 },
]
const T_CAN = 35 // °C
const FLUX = 5000 // W/m2 through every layer (steady state, one direction)
// The drop across a layer is heat flux x thickness / conductivity: 0.025 K, 2.5 K, 5 K, 0.1 K.
const DROPS = PATH.map((l) => (FLUX * (l.mm / 1000)) / l.k)
const TEMPS = DROPS.reduce<number[]>((acc, d) => [...acc, acc.at(-1)! - d], [T_CAN]).map((t) => Math.round(t * 10) / 10)
const PAD_SHARE = Math.round((DROPS[2]! / DROPS.reduce((x, y) => x + y, 0)) * 100)

export function LayersDemo() {
  return (
    <Slide>
    <Columns cols="1:3.2" gap={4} grow align="stretch">
      <Stack gap={4} justify="between">
        <Stack gap={3}>
          <Kicker>From cell to coolant</Kicker>
          <Title size="heading">Where does the heat get stuck?</Title>
        </Stack>
        <Stack gap={2}>
          <Reveal at="pad" from={{ y: 24 }}>
            <Stat value={PAD_SHARE} unit="%" size={150} label="of the drop is in the pad" at="pad" />
          </Reveal>
          <Sample>invented thicknesses and heat</Sample>
        </Stack>
      </Stack>
      <LayerStack
        unit="mm"
        title="Layers from the cell can to the cold plate with the temperature at each boundary"
        layers={[
          { name: 'Cell can', thickness: 1, note: 'aluminium' },
          { name: 'Plastic film', thickness: 0.1, note: 'insulates', color: 'series-4' },
          { name: 'Thermal pad', thickness: 2, note: 'fills the gaps', color: 'accent' },
          { name: 'Cold plate', thickness: 4, note: 'aluminium' },
        ]}
        toScale
        curve={{ label: 'Temperature', unit: '°C', values: TEMPS, at: 'curve' }}
        focus={{ layers: [0, 1, 2, 3], pad: 2 }}
      />
    </Columns>
    </Slide>
  )
}
