import { CAR, CAR_LAYOUT, zoomHero, zoomRig } from 'slidelab'

export const ZOOM_FRAME = { left: 0.3, right: 0.03, top: 0.03, bottom: 0.1 }
export const zoom = zoomRig({ frame: ZOOM_FRAME })

// The sizes in the captions come from the model, so they stay true if it changes.
const hero = zoomHero()
const mm = (m: number) => `${Math.round(m * 1000)} mm`
const m1 = (m: number) => `${m.toFixed(1)} m`
const P = CAR_LAYOUT.pack
export const SIZES = {
  car: m1(CAR.length),
  pack: `${m1(P.x1 - P.x0)} by ${m1(P.halfWidth * 2)}`,
  module: `${mm(hero.size.w)} by ${mm(hero.size.d)}`,
  cells: hero.count,
  cell: `${mm(0.021)} across and ${mm(0.07)} tall`,
}
