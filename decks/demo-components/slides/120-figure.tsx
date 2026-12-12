import { Columns, defineSlide, Figure, Frame, List } from 'slidelab'
import cell from '../assets/cell.svg'

export default defineSlide({
  title: 'Figure',
  steps: ['look', 'read'],
  master: { section: 'Media' },
  component: () => (
    <Frame title="Inside a cylindrical cell">
      <Columns cols="3:2" gap={5} grow align="stretch">
        <Figure src={cell} alt="Cross-section of a cylindrical cell: a long sheet of electrodes rolled into a spiral" caption="Spiral winding, drawn schematically" credit="Sample illustration" grow fit="contain" />
        <List
          size="small"
          steps={['look', 'read']}
          items={[
            { text: 'Two thin electrodes and a separator are rolled into one cylinder.', note: 'Red and blue lines in the drawing' },
            { text: 'Rolling packs a large area into a small can.' },
          ]}
        />
      </Columns>
    </Frame>
  ),
})
