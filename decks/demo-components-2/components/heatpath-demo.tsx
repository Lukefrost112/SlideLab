import { Network, Slide, Title } from 'slidelab'
import type { NetNode } from 'slidelab'
import { Sample } from './Sample.tsx'

// Heat from the core of a cell to the coolant, in thermal resistances (K/W, sample numbers). 10 W through 0.8 + 0.2 + 1.5 + 0.5 + 1.0 = 4 K/W
// is 40 K in all: 8 K in the roll, 2 in the can, 15 in the pad, 5 in the plate and 10 in the coolant film. With the coolant at 25 °C, the core is at 65 °C.
const PATH: NetNode = {
  series: [
    { name: 'Jelly roll', value: 0.8, at: 'inside' },
    { name: 'Can', value: 0.2, at: 'inside' },
    { name: 'Pad', value: 1.5, at: 'outside' },
    { name: 'Plate', value: 0.5, at: 'outside' },
    { name: 'Film', value: 1.0, at: 'outside' },
  ],
}

export function HeatPathDemo() {
  return (
    <Slide>
      <Title size="heading">The pad costs more degrees than any other part</Title>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <Network
          title="Heat path from the core of a cell to the coolant, with the temperature drop on each part drawn as a staircase"
          network={PATH}
          unit="K/W"
          drive={{ through: 10, throughUnit: 'W', acrossUnit: 'K' }}
          solveAt="flows"
          staircase={{ at: 'stairs', base: 25, unit: '°C' }}
        />
      </div>
      <Sample>invented numbers</Sample>
    </Slide>
  )
}
