import { defineSlide } from 'slidelab'

export default defineSlide({
  title: 'font-too-small',
  component: () => <p style={{ position: 'absolute', left: 200, top: 400, margin: 0, fontSize: 16 }}>Sixteen pixel text</p>,
})
