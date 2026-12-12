import { defineSlide, Morph } from 'slidelab'

export default defineSlide({
  title: 'Morph, first slide',
  steps: ['small', 'wide'],
  transition: 'push',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Morph id="card" style={{ position: 'absolute', left: 160, top: 240, width: 420, height: 420, borderRadius: 210, background: 'var(--color-accent)' }} />
      <Morph id="label" as="h1" style={{ position: 'absolute', left: 160, top: 120, margin: 0, fontSize: 96, fontWeight: 800, letterSpacing: '-0.03em' }}>
        Alpha
      </Morph>
    </div>
  ),
})
