import { defineSlide, Loop, Slide } from 'slidelab'
import { carCycle } from '../components/heatpump.ts'

const cycle = carCycle(5)

export default defineSlide({
  title: 'The circuit',
  steps: ['symbols', 'compressor', 'condenser', 'valve', 'evaporator', 'running'],
  master: { section: 'Heat pump' },
  notes: 'Four machines, one fluid. The signs first, then each machine grows into what is inside it, then the whole circuit runs with its numbers.',
  component: () => (
    <Slide bleed>
      <div style={{ position: 'absolute', inset: '112px 64px 84px' }}>
        <Loop
          cycle={cycle}
          focus={{ symbols: 'none', compressor: 'compressor', condenser: 'condenser', valve: 'valve', evaporator: 'evaporator', running: 'all' }}
          points={{ symbols: 'none', compressor: 'numbers', running: 'values' }}
          energy={{ symbols: false, running: true }}
          marker={{ symbols: false, running: true }}
          title="A heat pump circuit: compressor, condenser, expansion valve and evaporator, with the fluid running round"
        />
      </div>
    </Slide>
  ),
})
