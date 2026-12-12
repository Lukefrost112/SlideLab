import { defineSlide } from 'slidelab'

export default defineSlide({
  title: 'outside-safe-area',
  component: () => <p style={{ position: 'absolute', left: 20, top: 400, margin: 0 }}>Too close to the edge</p>,
})
