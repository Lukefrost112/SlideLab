// Zoom maths: a picture, a frame on it and an enlarged inset of what is inside the frame. Pure.

export interface Rect { x: number; y: number; w: number; h: number }
/** The frame in fractions of the picture: left, top, width. The height follows from the shape of the inset. */
export interface FrameSpec { x: number; y: number; w: number }

export const INSET_ASPECT = 1.2

export interface ZoomLayout { picture: Rect; inset: Rect; insetAspect: number }

/** Picture on the left at full height, inset on the right, both centred on the same line. */
export function zoomLayout(W: number, H: number, pictureAspect: number, gap = 90): ZoomLayout {
  if (!(pictureAspect > 0)) throw new Error(`<Zoom> the picture's shape is ${pictureAspect}; give its width and height in pixels`)
  const maxPicW = Math.max(0, W - gap) * 0.58
  let pw = Math.min(H * pictureAspect, maxPicW)
  let ph = pw / pictureAspect
  // the inset is always 6 : 5, so a frame that fits at one size of the slide fits at every size
  const insetW = Math.min(W - gap - pw, H * INSET_ASPECT)
  const insetH = insetW / INSET_ASPECT
  const top = (H - Math.max(ph, insetH)) / 2
  return {
    picture: { x: 0, y: top + (Math.max(ph, insetH) - ph) / 2, w: pw, h: ph },
    inset: { x: W - insetW, y: top + (Math.max(ph, insetH) - insetH) / 2, w: insetW, h: insetH },
    insetAspect: INSET_ASPECT,
  }
}

/** Throws unless the frame lies wholly inside the picture; returns its height as a fraction of the picture's height. */
export function frameHeight(f: FrameSpec, pictureAspect: number, insetAspect: number): number {
  if (!(f.w > 0 && f.w <= 1)) throw new Error(`<Zoom> a frame is ${f.w} of the picture wide; it must be above 0 and at most 1`)
  const h = (f.w / insetAspect) * pictureAspect // fractions of the picture's height: width in picture widths = f.w, picture is `aspect` wider than tall
  if (f.x < -1e-9 || f.y < -1e-9 || f.x + f.w > 1 + 1e-9 || f.y + h > 1 + 1e-9) {
    throw new Error(`<Zoom> the frame at x ${f.x}, y ${f.y}, width ${f.w} would reach outside the picture (its height is ${Number(h.toFixed(3))}, so y can be at most ${Number((1 - h).toFixed(3))} and x at most ${Number((1 - f.w).toFixed(3))})`)
  }
  return h
}

/** The frame as a rectangle in pixels of the layout. */
export function frameRect(f: FrameSpec, layout: ZoomLayout, pictureAspect: number): Rect {
  const h = frameHeight(f, pictureAspect, layout.insetAspect)
  const p = layout.picture
  return { x: p.x + f.x * p.w, y: p.y + f.y * p.h, w: f.w * p.w, h: h * p.h }
}

/** How many times larger the inset shows things than the picture does on the slide: inset width over the width of the part of the picture inside the frame. */
export const magnification = (f: FrameSpec, layout: ZoomLayout): number => layout.inset.w / (f.w * layout.picture.w)

/**
 * The transform that fills the inset with the inside of the frame: a picture of natural size nw x nh, scaled by s and moved by (tx, ty)
 * inside a box the size of the inset.
 */
export function insetTransform(f: FrameSpec, layout: ZoomLayout, nw: number): { s: number; tx: number; ty: number } {
  const s = (layout.inset.w / (f.w * nw)) // inset px per natural px
  const natH = nw / (layout.picture.w / layout.picture.h)
  return { s, tx: -f.x * nw * s, ty: -f.y * natH * s }
}

/** The two lines that join the frame to the inset: the pair of corners that does not cross the picture's own content more than it must (top-right to top-left, bottom-right to bottom-left). */
export function connectors(frame: Rect, inset: Rect): [[number, number, number, number], [number, number, number, number]] {
  return [
    [frame.x + frame.w, frame.y, inset.x, inset.y],
    [frame.x + frame.w, frame.y + frame.h, inset.x, inset.y + inset.h],
  ]
}
