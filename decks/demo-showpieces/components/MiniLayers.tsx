import { Parallax, ParallaxLayer } from 'slidelab'

// Five thin layers, a small picture of depth: for the gallery tile. Steps `stack` and `apart` come from a StepLoop.
const COLORS = ['#d8d2c4', '#ff7a2f', '#6fb3c8', '#9a968c', 'rgba(239,233,221,0.14)']
const z = (k: number) => ({ stack: k * 20, apart: k * 150 })
const y = (k: number) => ({ stack: 40 - k * 4, apart: 80 - k * 34 })
const x = (k: number) => ({ stack: k * 4, apart: k * 26 - 40 })

export function MiniLayers() {
  return (
    <Parallax camera={{ stack: { rx: 6, ry: -14 }, apart: { rx: 3, ry: -26 } }} pivot={260} perspective={900} drift={4} duration={1.6}>
      {COLORS.map((c, i) => {
        const k = 4 - i
        return (
          <ParallaxLayer key={i} z={z(k)} x={x(k)} y={y(k)} duration={1.6}>
            <div style={{ position: 'absolute', left: 130, top: 80, width: 300, height: 150, borderRadius: 16, background: c, boxShadow: '0 0 0 2px rgba(239,233,221,0.55) inset' }} />
          </ParallaxLayer>
        )
      })}
    </Parallax>
  )
}
