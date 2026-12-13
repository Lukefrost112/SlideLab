import { defineSlide, Loop } from 'slidelab'
import { carCycle } from '../components/heatpump.ts'
import { TitledArea } from '../components/TitledArea.tsx'

const cycle = carCycle(5)

export default defineSlide({
  title: 'The circuit',
  steps: ['symbols', 'compressor', 'condenser', 'valve', 'evaporator', 'running'],
  master: { section: 'Heat pump' },
  notes: 'Four machines, one fluid. The signs first, then each machine grows into what is inside it, then the whole circuit runs with its numbers. Sample conditions: 5 degC outdoors, 3 kW of heat.',
  component: () => (
    <TitledArea title="Four machines, one fluid, going round" note="5 °C outdoors, 3 kW of heat">
      <Loop
        cycle={cycle}
        focus={{ symbols: 'none', compressor: 'compressor', condenser: 'condenser', valve: 'valve', evaporator: 'evaporator', running: 'all' }}
        points={{ symbols: 'none', compressor: 'numbers', running: 'values' }}
        energy={{ symbols: false, running: true }}
        marker={{ symbols: false, running: true }}
        title="A heat pump circuit: compressor, condenser, expansion valve and evaporator, with the fluid running round"
      />
    </TitledArea>
  ),
})
