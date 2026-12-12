import { defineSlide, Loop, PropertyPlot, Slide } from 'slidelab'
import { carCycle } from '../components/heatpump.ts'

const cycle = carCycle(5)

export default defineSlide({
  title: 'Circuit and diagram',
  steps: ['dome', 'cycle', 'run'],
  master: { section: 'Heat pump' },
  notes: 'The numbers on the pipes are the numbers on the diagram. The dot goes round both at once.',
  component: () => (
    <Slide bleed>
      <div style={{ position: 'absolute', inset: '112px 64px 84px', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gridTemplateRows: 'minmax(0,1fr)', gap: 24 }}>
        <div style={{ position: 'relative' }}>
          <Loop cycle={cycle} focus="all" energy={false} points={{ dome: 'none', cycle: 'numbers' }} marker={{ dome: false, run: true }} />
        </div>
        <div style={{ position: 'relative' }}>
          <PropertyPlot cycle={cycle} show={{ dome: 'dome', cycle: 'cycle' }} marker={{ dome: false, run: true }} energy={{ dome: false, run: true }} domain={{ x: [150, 500], y: [1, 20] }} />
        </div>
      </div>
    </Slide>
  ),
})
