import { defineSlide, Frame, Sankey } from 'slidelab'

// Sample figures, invented and rounded: where the energy of one litre of petrol goes in a small car.
export default defineSlide({
  title: 'Sankey',
  steps: ['fuel', 'engine', 'drive'],
  master: { section: 'Charts' },
  component: () => (
    <Frame title="Most of the fuel leaves as heat">
      <Sankey
        unit="MJ"
        nodes={[
          { id: 'fuel', label: 'Fuel', color: 'series-2' },
          { id: 'engine', label: 'Engine', color: 'series-2' },
          { id: 'heat', label: 'Exhaust and coolant', color: 'muted' },
          { id: 'work', label: 'Shaft work', color: 'series-1' },
          { id: 'drive', label: 'Moves the car', color: 'series-1' },
          { id: 'loss', label: 'Gearbox and tyres', color: 'muted' },
        ]}
        links={[
          { from: 'fuel', to: 'engine', value: 32, at: 'fuel' },
          { from: 'engine', to: 'heat', value: 24, at: 'engine' },
          { from: 'engine', to: 'work', value: 8, at: 'engine' },
          { from: 'work', to: 'drive', value: 6.5, at: 'drive' },
          { from: 'work', to: 'loss', value: 1.5, at: 'drive' },
        ]}
      />
    </Frame>
  ),
})
