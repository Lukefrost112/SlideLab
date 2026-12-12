import { defineSlide } from 'slidelab'

export default defineSlide({
  title: 'text-clipped',
  component: () => (
    <div style={{ position: 'absolute', left: 200, top: 400, width: 300, overflow: 'hidden', whiteSpace: 'nowrap' }}>
      This sentence is far too long for its box
    </div>
  ),
})
