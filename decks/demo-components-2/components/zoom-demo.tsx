import { Slide, Title, Zoom } from 'slidelab'
import { PACK_H, PACK_W, PackDetail } from './PackDetail.tsx'
import { Sample } from './Sample.tsx'

export function ZoomDemo() {
  return (
    <Slide>
      <Title size="heading">One sensor watches four cells</Title>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <Zoom
          title="A pack from above, enlarged in three steps down to a single weld"
          pictureSize={{ width: PACK_W, height: PACK_H }}
          frame={{
            pack: { x: 0.15, y: 0.03, w: 0.7 },
            group: { x: 0.34, y: 0.3, w: 0.36 },
            sensor: { x: 0.44, y: 0.5, w: 0.12 },
          }}
        >
          <PackDetail />
        </Zoom>
      </div>
      <Sample>invented pack</Sample>
    </Slide>
  )
}
