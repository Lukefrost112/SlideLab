import { defineSlide, Morph } from 'slidelab'

export default defineSlide({
  title: 'Morph, second slide',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Morph id="card" style={{ position: 'absolute', left: 960, top: 560, width: 800, height: 280, borderRadius: 24, background: 'var(--color-accent-2)' }} />
      <Morph id="label" as="h1" style={{ position: 'absolute', left: 960, top: 420, margin: 0, fontSize: 56, fontWeight: 600, color: 'var(--color-accent-2)' }}>
        Alpha
      </Morph>
    </div>
  ),
})
