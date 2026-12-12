import { defineSlide } from 'slidelab'

export default defineSlide({
  title: 'font-fallback',
  component: () => (
    <p style={{ position: 'absolute', left: 200, top: 400, margin: 0, fontFamily: '"Playfair Display Nowhere", "Not Installed Either"' }}>Set in a font that is not installed</p>
  ),
})
