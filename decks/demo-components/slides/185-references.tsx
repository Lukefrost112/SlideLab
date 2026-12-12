import { defineSlide, Frame } from 'slidelab'
import { References } from '../references.ts'

export default defineSlide({
  title: 'References',
  master: { section: 'Pages' },
  component: () => (
    <Frame title="References">
      <References />
    </Frame>
  ),
})
