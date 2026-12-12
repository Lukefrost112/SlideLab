import { Cpu, Factory, Truck } from 'lucide-react'
import { defineSlide, Frame, Process, Stack, Timeline } from 'slidelab'

export default defineSlide({
  title: 'Process, timeline',
  steps: ['one', 'two', 'three'],
  master: { section: 'Blocks' },
  component: () => (
    <Frame title="From cell to car">
      <Stack gap={6}>
        <Process
          steps={[
            { title: 'Make cells', text: 'Coat, dry, roll and seal.', icon: Factory, at: 'one' },
            { title: 'Build packs', text: 'Weld cells, add a manager.', icon: Cpu, at: 'two' },
            { title: 'Ship', text: 'Packs travel at half charge.', icon: Truck, at: 'three' },
          ]}
        />
        <Timeline
          items={[
            { label: '1991', title: 'First sale', text: 'Sample date for the demo', at: 'one' },
            { label: '2000s', title: 'Laptops', text: 'Cells pack into every bag', at: 'two' },
            { label: '2010s', title: 'Cars', text: 'Packs grow to hundreds of cells', at: 'three' },
          ]}
        />
      </Stack>
    </Frame>
  ),
})
