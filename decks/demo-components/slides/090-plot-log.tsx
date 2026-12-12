import { defineSlide, Frame, Plot, Points } from 'slidelab'

export default defineSlide({
  title: 'Log axis',
  steps: ['stores', 'fuels'],
  master: { section: 'Charts' },
  component: () => (
    <Frame title="Fuel packs a thousand times more per kilogram">
      <Plot x={{ scale: 'band' }} y={{ scale: 'log', domain: [10, 100000], label: 'Energy per kilogram', unit: 'Wh/kg' }} title="Specific energy of stores on a log axis">
        <Points data={[['Lead-acid', 40], ['Li-ion', 250], ['Hydrogen', 1400]]} at="stores" size={16} />
        <Points data={[['Petrol', 12800], ['Diesel', 13500]]} at="fuels" size={16} color="accent" />
      </Plot>
    </Frame>
  ),
})
