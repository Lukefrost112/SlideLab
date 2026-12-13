import type { ReactNode } from 'react'
import { useStep } from '../../core/steps.ts'
import { FitBox } from '../chart/FitBox.tsx'
import { clamp01 } from '../chart/scales.ts'
import { useByStep, useReached, useStepIds } from '../util.ts'
import { connectors, frameRect, frameHeight, insetTransform, magnification, zoomLayout } from './zoom.ts'
import type { FrameSpec } from './zoom.ts'

export interface ZoomProps {
  /** The picture, laid out at this natural size in pixels (`width` x `height`); it is shown scaled to fit. Anything that renders without a size of its own: a drawing, an image, a diagram. */
  children: ReactNode
  /** Natural size of the picture in pixels. */
  pictureSize: { width: number; height: number }
  /** Where the frame is at each step, in fractions of the picture: left, top, width. The height follows from the shape of the inset. It travels between steps and stays between steps that do not mention it. Before the first step named, only the picture shows. */
  frame: Record<string, FrameSpec>
  /** Write the magnification on the inset (`×3.2`). Default true. */
  showMagnification?: boolean
  width?: number
  height?: number
  title?: string
}

export function Zoom(props: ZoomProps) {
  const { width: nw, height: nh } = props.pictureSize
  if (!(nw > 0 && nh > 0)) throw new Error('<Zoom> pictureSize needs a width and a height above 0')
  const L = zoomLayout(1728, 640, nw / nh)
  Object.entries(props.frame).forEach(([k, f]) => {
    try { frameHeight(f, nw / nh, L.insetAspect) } catch (e) { throw new Error(`${(e as Error).message} (step "${k}")`) }
  })
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Body {...props} width={w} height={h} />}</FitBox>
}

function pickLatest<T>(map: Record<string, T>, ids: string[], index: number): T | undefined {
  let best: T | undefined
  let at = -1
  for (const [k, v] of Object.entries(map)) {
    const i = ids.indexOf(k)
    if (i >= 0 && i <= index && i > at) { best = v; at = i }
  }
  return best
}

function Body(props: ZoomProps & { width: number; height: number }) {
  const { width: W, height: H } = props
  const { width: nw, height: nh } = props.pictureSize
  const step = useStep()
  const ids = useStepIds()
  const aspect = nw / nh
  const L = zoomLayout(W, H, aspect)
  const firstId = ids.find((id) => id in props.frame)!
  const firstFrame = props.frame[firstId]!
  const cur = pickLatest(props.frame, ids, step.index) ?? firstFrame
  const f = useByStep({ [step.id]: [cur.x, cur.y, cur.w] }, { duration: 1.3, ease: 'power2.inOut' })
  const fr: FrameSpec = { x: f[0]!, y: f[1]!, w: f[2]! }
  const shown = clamp01(useReached(firstId, 0, 1, { duration: 0.7 }))
  const rect = frameRect(fr, L, aspect)
  const t = insetTransform(fr, L, nw)
  const [c1, c2] = connectors(rect, L.inset)
  const mag = magnification(fr, L)
  const sPic = L.picture.w / nw
  return (
    <div className="sl-zm" style={{ width: W, height: H }} role="img" aria-label={props.title ?? 'Picture with an enlarged inset'}>
      <div className="sl-zm-pic" style={{ left: L.picture.x, top: L.picture.y, width: L.picture.w, height: L.picture.h }}>
        <div style={{ width: nw, height: nh, transform: `scale(${sPic})`, transformOrigin: '0 0' }}>{props.children}</div>
      </div>
      <div className="sl-zm-inset" data-lab-allow="off-stage text-clipped" style={{ left: L.inset.x, top: L.inset.y, width: L.inset.w, height: L.inset.h, opacity: shown }}>
        <div style={{ width: nw, height: nh, transform: `translate(${t.tx}px, ${t.ty}px) scale(${t.s})`, transformOrigin: '0 0' }}>{props.children}</div>
      </div>
      <svg className="sl-zm-over" width={W} height={H} viewBox={`0 0 ${W} ${H}`} opacity={shown}>
        <line className="sl-zm-conn" x1={c1[0]} y1={c1[1]} x2={c1[2]} y2={c1[3]} />
        <line className="sl-zm-conn" x1={c2[0]} y1={c2[1]} x2={c2[2]} y2={c2[3]} />
        <rect className="sl-zm-frame" x={rect.x} y={rect.y} width={rect.w} height={rect.h} />
        <rect className="sl-zm-edge" x={L.inset.x} y={L.inset.y} width={L.inset.w} height={L.inset.h} />
        {props.showMagnification !== false && (
          <g>
            <rect className="sl-zm-tag" x={L.inset.x + L.inset.w - 150} y={L.inset.y + L.inset.h - 66} width={150} height={66} />
            <text className="sl-zm-mag" x={L.inset.x + L.inset.w - 75} y={L.inset.y + L.inset.h - 33} textAnchor="middle" dominantBaseline="central">{`×${mag < 10 ? mag.toFixed(1).replace(/\.0$/, '') : Math.round(mag)}`}</text>
          </g>
        )}
      </svg>
    </div>
  )
}
