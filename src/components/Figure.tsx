import type { ReactNode } from 'react'

/** An image with a caption and a credit. `alt` is required; `alt=""` says it is decoration. */
export function Figure(props: { src: string; alt: string; caption?: ReactNode; credit?: string; fit?: 'cover' | 'contain'; ratio?: string; width?: number | string; height?: number | string; grow?: boolean }) {
  return (
    <figure className="sl-figure" style={{ width: props.width, height: props.grow ? '100%' : props.height, flex: props.grow ? 1 : undefined }}>
      <div className="sl-figure-frame" style={{ aspectRatio: props.height === undefined && !props.grow ? (props.ratio ?? '16 / 10') : undefined }}>
        <img src={props.src} alt={props.alt} style={{ objectFit: props.fit ?? 'cover' }} />
      </div>
      {(props.caption || props.credit) && (
        <figcaption>
          {props.caption && <span className="sl-figure-caption">{props.caption}</span>}
          {props.credit && <span className="sl-figure-credit">{props.credit}</span>}
        </figcaption>
      )}
    </figure>
  )
}

/** A video file. It is muted; in a PDF it shows the frame at the poster time. */
export function Video(props: { src: string; poster?: string; caption?: ReactNode; loop?: boolean; autoPlay?: boolean; ratio?: string; width?: number | string }) {
  return (
    <figure className="sl-figure" style={{ width: props.width }}>
      <div className="sl-figure-frame" style={{ aspectRatio: props.ratio ?? '16 / 9' }}>
        <video src={props.src} poster={props.poster} muted playsInline loop={props.loop} autoPlay={props.autoPlay} preload="auto" style={{ objectFit: 'cover' }} />
      </div>
      {props.caption && (
        <figcaption>
          <span className="sl-figure-caption">{props.caption}</span>
        </figcaption>
      )}
    </figure>
  )
}
