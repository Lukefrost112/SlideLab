import { buildZoom, defineSlide, Kicker, PartLabel, Rig, Scene, Title, useStep } from 'slidelab'
import { SIZES, ZOOM_FRAME, zoom } from '../components/zoom.ts'

const CAPTION = {
  car: `An electric car, ${SIZES.car} long.`,
  floor: `Under the floor lies the battery pack, ${SIZES.pack}.`,
  module: `One of its ten modules: ${SIZES.module}, with ${SIZES.cells} cells.`,
  cell: `One cell, ${SIZES.cell}, lifted out of its module.`,
  inside: 'Cut open: metal foils rolled round a pin inside a steel can. Layers drawn thicker than real.',
} as const

function Caption() {
  const step = useStep()
  return <div style={{ fontFamily: 'var(--font-sans)', fontSize: 30, lineHeight: 1.3, color: 'var(--color-fg)' }}>{CAPTION[step.id as keyof typeof CAPTION]}</div>
}

export default defineSlide({
  title: 'Zoom',
  steps: ['car', 'floor', 'module', 'cell', 'inside'],
  pdf: 'all',
  master: false,
  component: () => (
    <>
      <Scene frame={ZOOM_FRAME}>
        <Rig rig={zoom} object={() => buildZoom()} state={{ car: 'car', floor: 'floor', module: 'module', cell: 'cell', inside: 'inside' }} />
        <PartLabel part="cellCan" at="inside" side="right">Steel can</PartLabel>
        <PartLabel part="cellAnode" at="inside" side="right">Anode</PartLabel>
        <PartLabel part="cellCathode" at="inside" side="right">Cathode</PartLabel>
      </Scene>
      <div style={{ position: 'absolute', left: 'var(--margin)', top: 'var(--margin)', width: 520, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Kicker>From the car to one cell</Kicker>
        <Title size="heading">Zooming in on the battery</Title>
        <Caption />
      </div>
    </>
  ),
})
