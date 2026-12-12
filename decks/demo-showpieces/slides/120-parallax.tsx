import { defineSlide, Parallax, ParallaxLayer, SplitText } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)', zIndex: 5 } as const
const cap = { position: 'absolute', left: 96, bottom: 72, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.06em', color: 'var(--color-fg)', zIndex: 5 } as const

// The five layers of a cell, front to back. `gap` is how far apart they sit by step.
const gap = (k: number) => ({ stack: k * 46, apart: k * 260, through: k * 260, together: k * 70 })
// ...and how they step up and across, so that each one shows its name above the one in front
const rise = (k: number) => ({ stack: 110 - k * 14, apart: 232 - k * 112, through: 232 - k * 112, together: 120 - k * 26 })
const side = (k: number) => ({ stack: k * 12, apart: k * 40 - 80, through: k * 40 - 80, together: k * 22 })
const ALLOW = 'contrast text-overlap text-covered off-stage text-clipped outside-safe-area'

const panel = (bg: string): React.CSSProperties => ({
  position: 'absolute', left: 430, top: 300, width: 1060, height: 400, borderRadius: 36,
  background: bg, boxShadow: '0 0 0 2px color-mix(in srgb, var(--color-fg) 70%, transparent) inset, 0 40px 90px -30px rgba(0,0,0,0.7)',
})
const name = { position: 'absolute', left: 40, top: 6, margin: 0, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 44, letterSpacing: '-0.02em', color: 'var(--color-bg)' } as const
const note = { position: 'absolute', right: 40, top: 16, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 26, letterSpacing: '0.03em', color: 'var(--color-bg)' } as const

export default defineSlide({
  title: 'Inside a cell, layer by layer',
  steps: ['stack', 'apart', 'through', 'together'],
  transition: 'fade',
  notes: 'A cell is a stack of thin layers. The camera turns and the layers lift away from each other in depth, then the camera flies between them.',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Parallax
        camera={{
          stack: { rx: 10, ry: -16 },
          apart: { rx: 3, ry: -22, x: 0 },
          through: { z: 1050, rx: 4, ry: -9, x: 0, y: 40 },
          together: { rx: 8, ry: -14 },
        }}
        pivot={700}
      >
        <ParallaxLayer z={gap(4)} x={side(4)} y={rise(4)}>
          <div style={panel('color-mix(in srgb, var(--color-fg) 88%, var(--color-bg))')}>
            <p data-lab-allow={ALLOW} style={name}>Collector</p>
            <p data-lab-allow={ALLOW} style={note}>COPPER FOIL, ABOUT 10 MICROMETRES</p>
          </div>
        </ParallaxLayer>
        <ParallaxLayer z={gap(3)} x={side(3)} y={rise(3)}>
          <div style={panel('var(--color-accent)')}>
            <p data-lab-allow={ALLOW} style={name}>Cathode</p>
            <p data-lab-allow={ALLOW} style={note}>METAL OXIDE THAT HOLDS LITHIUM</p>
          </div>
        </ParallaxLayer>
        <ParallaxLayer z={gap(2)} x={side(2)} y={rise(2)}>
          <div style={{ ...panel('repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-accent-2) 80%, var(--color-bg)) 0 14px, color-mix(in srgb, var(--color-accent-2) 55%, var(--color-bg)) 14px 28px)') }}>
            <p data-lab-allow={ALLOW} style={name}>Separator</p>
            <p data-lab-allow={ALLOW} style={note}>POROUS PLASTIC: IONS PASS, ELECTRONS DO NOT</p>
          </div>
        </ParallaxLayer>
        <ParallaxLayer z={gap(1)} x={side(1)} y={rise(1)}>
          <div style={panel('color-mix(in srgb, var(--color-bg) 40%, var(--color-fg))')}>
            <p data-lab-allow={ALLOW} style={name}>Anode</p>
            <p data-lab-allow={ALLOW} style={note}>GRAPHITE THAT STORES LITHIUM WHEN CHARGING</p>
          </div>
        </ParallaxLayer>
        <ParallaxLayer z={gap(0)} x={side(0)} y={rise(0)} opacity={{ stack: 0.92, apart: 0.8, through: 0, together: 0.92 }}>
          <div style={{ ...panel('color-mix(in srgb, var(--color-surface) 78%, transparent)'), boxShadow: '0 0 0 3px var(--color-fg) inset' }}>
            <p data-lab-allow={ALLOW} style={{ ...name, color: 'var(--color-fg)' }}>Casing</p>
            <p data-lab-allow={ALLOW} style={{ ...note, color: 'var(--color-fg)' }}>STEEL CAN OR ALUMINIUM POUCH</p>
          </div>
        </ParallaxLayer>
      </Parallax>
      <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 220, zIndex: 4, background: 'linear-gradient(to top, var(--color-bg) 25%, transparent)' }} />
      <p data-lab-allow="contrast" style={label}>04 / DEPTH</p>
      <SplitText as="p" at="stack" until="apart" by="chars" effect="fade" style={cap}>A CELL IS A STACK, ROLLED OR FOLDED</SplitText>
      <SplitText as="p" at="apart" until="through" by="chars" effect="fade" style={cap}>FIVE LAYERS, EACH DOING ONE JOB</SplitText>
      <SplitText as="p" at="through" until="together" by="chars" effect="fade" style={cap}>MOVE THE POINTER OR A FINGER TO LOOK AROUND</SplitText>
      <SplitText as="p" at="together" by="chars" effect="fade" style={cap}>TOGETHER: FAR LESS THAN A MILLIMETRE</SplitText>
    </div>
  ),
})
