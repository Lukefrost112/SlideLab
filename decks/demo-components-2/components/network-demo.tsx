import { Network, Slide, Title } from 'slidelab'
import type { NetNode } from 'slidelab'
import { Sample } from './Sample.tsx'

// A heat path out of a cell, as thermal resistances in K/W (sample numbers). By hand: 6 in parallel with (1 + 2) is 2, so the whole
// path is 0.5 + 0.5 + 2 = 3 K/W; 18 W through it is 54 K, of which 9 K + 9 K in the first two and 36 K across the pair.
const PATH: NetNode = {
  series: [
    { name: 'Cell', value: 0.5, at: 'inside' },
    { name: 'Can wall', value: 0.5, at: 'inside' },
    {
      name: 'Two ways out',
      equiv: 'equiv',
      parallel: [
        { name: 'Air gap', value: 6, at: 'ways' },
        { series: [{ name: 'Pad', value: 1, at: 'ways' }, { name: 'Cold plate', value: 2, at: 'ways' }] },
      ],
    },
  ],
}

export function NetworkDemo() {
  return (
    <Slide>
      <Title size="heading">Two ways out for the heat, and one is far better</Title>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <Network
          title="Heat path from a cell: cell, can wall, then an air gap in parallel with a pad and a cold plate in series"
          network={PATH}
          unit="K/W"
          drive={{ through: 18, throughUnit: 'W', acrossUnit: 'K' }}
          totalAt="total"
          totalLabel="Whole path"
          solveAt="flows"
        />
      </div>
      <Sample>invented numbers</Sample>
    </Slide>
  )
}
