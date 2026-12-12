import { defineSlide } from 'slidelab'

export default defineSlide({
  title: 'text-spills',
  component: () => (
    <div style={{ position: 'absolute', left: 200, top: 300, width: 400, height: 120, background: '#1e3a5f', padding: 20 }}>
      <p style={{ margin: 0, width: 700, whiteSpace: 'nowrap' }}>Text that is wider than the card it sits in</p>
    </div>
  ),
})
