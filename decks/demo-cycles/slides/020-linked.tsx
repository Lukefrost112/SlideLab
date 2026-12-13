import { defineSlide, Loop, PropertyPlot } from 'slidelab'
import { carCycle } from '../components/heatpump.ts'
import { TitledArea } from '../components/TitledArea.tsx'

const cycle = carCycle(5)

export default defineSlide({
  title: 'Circuit and diagram',
  steps: ['dome', 'cycle', 'run'],
  master: { section: 'Heat pump' },
  notes: 'The numbers on the pipes are the numbers on the diagram. The dot goes round both at once.',
  component: () => (
    <TitledArea title="The loop, drawn as pressure against enthalpy" note="5 °C outdoors" columns="minmax(0,1fr) minmax(0,1fr)">
      <div style={{ position: 'relative' }}>
        <Loop cycle={cycle} focus="all" energy={false} points={{ dome: 'none', cycle: 'numbers' }} marker={{ dome: false, run: true }} />
      </div>
      <div style={{ position: 'relative' }}>
        <PropertyPlot cycle={cycle} show={{ dome: 'dome', cycle: 'cycle' }} marker={{ dome: false, run: true }} energy={{ dome: false, run: true }} domain={{ x: [150, 500], y: [1, 20] }} />
      </div>
    </TitledArea>
  ),
})
