import { defineSlide } from 'slidelab'

export default defineSlide({
  title: 'text-covered',
  component: () => (
    <>
      <p style={{ position: 'absolute', left: 200, top: 400, margin: 0 }}>This sentence is hidden behind a card</p>
      <div style={{ position: 'absolute', left: 150, top: 380, width: 900, height: 120, background: '#1e3a5f' }} />
    </>
  ),
})
