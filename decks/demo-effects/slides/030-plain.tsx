import { defineSlide } from 'slidelab'

export default defineSlide({
  title: 'Plain',
  transition: 'iris',
  component: () => <h1 style={{ position: 'absolute', left: 160, top: 400, margin: 0, fontSize: 132 }}>Plain</h1>,
})
