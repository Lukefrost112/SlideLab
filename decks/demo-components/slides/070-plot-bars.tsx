import { Bars, defineSlide, Frame, Plot } from 'slidelab'

// Sample data: share of electricity by source in an invented region.
const share = {
  then: [{ x: 'Coal', y: 38 }, { x: 'Gas', y: 31 }, { x: 'Nuclear', y: 18 }, { x: 'Hydro', y: 8 }, { x: 'Wind', y: 4 }, { x: 'Solar', y: 1 }],
  now: [{ x: 'Coal', y: 12 }, { x: 'Gas', y: 24 }, { x: 'Nuclear', y: 17 }, { x: 'Hydro', y: 9 }, { x: 'Wind', y: 21 }, { x: 'Solar', y: 17 }],
}

export default defineSlide({
  title: 'Bars',
  steps: ['then', 'now'],
  master: { section: 'Charts' },
  component: () => (
    <Frame title="The mix moved in one decade">
      <Plot x={{}} y={{ label: 'Share of electricity', unit: '%', domain: [0, 40], ticks: 4 }} title="Sample shares by source, then and now">
        <Bars data={share} values color="muted" highlight={{ 4: 'accent', 5: 'accent' }} />
      </Plot>
    </Frame>
  ),
})
