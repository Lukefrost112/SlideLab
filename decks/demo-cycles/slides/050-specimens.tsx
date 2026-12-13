import { Compressor, Condenser, defineSlide, Evaporator, ExpansionValve } from 'slidelab'
import { Specimens } from '../components/Specimens.tsx'

export default defineSlide({
  title: 'Two looks',
  steps: ['signs', 'inside'],
  master: { section: 'Machines' },
  notes: 'Each machine has a sign for diagrams and a cutaway for explaining. Sample fluid conditions.',
  component: () => {
    const look = { signs: 'symbol', inside: 'cutaway' } as const
    return (
      <Specimens
        title="Each machine, from its sign to what is inside"
        items={[
          { name: 'Compressor', machine: <Compressor look={look} /> },
          { name: 'Condenser', machine: <Condenser look={look} /> },
          { name: 'Expansion valve', machine: <ExpansionValve look={look} /> },
          { name: 'Evaporator', machine: <Evaporator look={look} /> },
        ]}
      />
    )
  },
})
