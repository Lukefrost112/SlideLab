import { defineSlide, Frame, Text } from 'slidelab'
import { Cite } from '../references.ts'

export default defineSlide({
  title: 'Citing',
  master: { section: 'Pages' },
  component: () => (
    <Frame title="Citations link to the list">
      <Text size="large" max={1300}>
        A kilowatt-hour is 3.6 megajoules <Cite id="units" />, and a cell stores a few tens of watt-hours <Cite id="cells" /> when the cell is small, as
        shown by sample measurements <Cite id="sample" />.
      </Text>
    </Frame>
  ),
})
