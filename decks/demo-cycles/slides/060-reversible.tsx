import { defineSlide, Loop, Slide } from 'slidelab'
import { carCycle } from '../components/heatpump.ts'

const cycle = carCycle(5)

export default defineSlide({
  title: 'Heating and cooling',
  steps: ['heating', 'cooling'],
  master: { section: 'Heat pump' },
  notes: 'Same machines, same fluid: only which side is the cabin changes. A real car does it with a four-way valve; here only the words and the heat arrows follow.',
  component: () => (
    <Slide bleed>
      <div style={{ position: 'absolute', inset: '112px 64px 84px' }}>
        <Loop cycle={cycle} mode={{ heating: 'heating', cooling: 'cooling' }} points="numbers" marker />
      </div>
    </Slide>
  ),
})
