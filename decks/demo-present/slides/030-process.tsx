import { Cpu, Factory, Truck } from 'lucide-react'
import { defineSlide, Frame, Process } from 'slidelab'

export default defineSlide({
  title: 'From cell to car',
  steps: ['one', 'two', 'three'],
  notes: 'One idea per step: make, build, ship.',
  master: { section: 'Process' },
  component: () => (
    <Frame title="From cell to car">
      <Process
        steps={[
          { title: 'Make cells', text: 'Coat, dry, roll and seal.', icon: Factory, at: 'one' },
          { title: 'Build packs', text: 'Weld cells, add a manager.', icon: Cpu, at: 'two' },
          { title: 'Ship', text: 'Packs travel at half charge.', icon: Truck, at: 'three' },
        ]}
      />
    </Frame>
  ),
})
