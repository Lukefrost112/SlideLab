import { defineSlide } from 'slidelab'

export default defineSlide({
  title: 'contrast',
  component: () => (
    <div style={{ position: 'absolute', inset: 0, background: '#eeeeee' }}>
      <p style={{ position: 'absolute', left: 200, top: 400, margin: 0, color: '#dddddd' }}>Pale grey on lighter grey</p>
    </div>
  ),
})
