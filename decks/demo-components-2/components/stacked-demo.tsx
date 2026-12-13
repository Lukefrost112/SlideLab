import { Slide, StackedBars, Title } from 'slidelab'
import { Sample } from './Sample.tsx'

// Heat made while charging 100 Wh into a pack, at different speeds (sample numbers, in watt-hours).
const RATES = ['0.5 C', '1 C', '2 C', '3 C']
const CELL = [2, 3, 6, 10]
const WIRING = [1, 2, 4, 6]

export function StackedDemo() {
  return (
    <Slide>
      <Title size="heading">Faster charging turns more of the energy into heat</Title>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <StackedBars
          title="Heat made while charging 100 Wh, by charging speed"
          categories={RATES}
          series={[
            { label: 'Heat in the cells', values: CELL, color: 'series-2', at: 'cells' },
            { label: 'Heat in the wiring', values: WIRING, color: 'series-3', at: 'wiring' },
          ]}
          y={{ label: 'Heat made', unit: 'Wh', ticks: 4 }}
        />
      </div>
      <Sample>invented numbers</Sample>
    </Slide>
  )
}
