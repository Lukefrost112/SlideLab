import { defineSlide, Particles } from 'slidelab'

export default defineSlide({
  title: 'Particles',
  steps: ['scatter', 'text', 'shape', 'ring'],
  transition: 'zoom-through',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <p style={{ position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-muted)' }}>04 / PARTICLES</p>
      <Particles
        count={16000}
        size={3.2}
        style={{ left: 0, top: 0 }}
        shapes={{
          scatter: 'scatter',
          text: { text: 'Gather.', size: 420 },
          shape: { path: 'M50 6 L60 38 L94 38 L66 58 L77 92 L50 71 L23 92 L34 58 L6 38 L40 38 Z', viewBox: [0, 0, 100, 100] },
          ring: 'ring',
        }}
      />
    </div>
  ),
})
