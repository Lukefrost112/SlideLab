import { Mesh, Object3D } from 'three'
import { sleeve } from '../blocks.ts'
import { makeMaterial } from '../look/materials.ts'
import { defineRig } from '../rig/resolve.ts'
import type { FrameInsets, PartMap } from '../rig/types.ts'
import { buildCell, cellParts } from './cell.ts'
import { buildCar, carHero, carParts } from './car.ts'


// One flight from the whole car to the inside of one of its cells. One scene: the car (`buildCar({ hero: true })`) with the detailed
// cell (`buildCell`, 21 mm by 70 mm) standing in the module, exactly where one of the pack's round cell tops is. The pack's other cells are the
// same size and the same place as before; only the one the camera ends in is detailed. The detailed cell and its socket are hidden until the
// camera is close, and the plain top of that cell is hidden when they appear, in the same move, so the swap never shows in a still.

const CAP = (s: string) => s[0]!.toUpperCase() + s.slice(1)
const DIAMETER = 0.021, HEIGHT = 0.07

export const zoomHero = () => carHero()

export function buildZoom(): Object3D {
  const root = buildCar({ hero: true })
  const hero = carHero()
  const cell = buildCell({ kind: 'cylindrical', diameter: DIAMETER, height: HEIGHT })
  const wrap = new Mesh(sleeve(DIAMETER / 2 + 0.00006, DIAMETER / 2, HEIGHT - 0.0016, 28).translate(0, 0.0008, 0), makeMaterial('plastic', { color: '#1b4f9c', roughness: 0.35, cap: '#2f62b0' }))
  wrap.name = 'Wrap'
  cell.add(wrap)
  cell.name = 'HeroCell'
  cell.position.set(hero.position[0], hero.position[1] + 0.0006 - HEIGHT, hero.position[2])
  cell.traverse((o) => { if ((o as Mesh).isMesh) o.castShadow = true })
  root.add(cell)
  return root
}

export function zoomParts(): PartMap {
  const out: PartMap = { ...carParts(), heroModule: 'HeroModule', heroCells: 'HeroCells', heroTop: 'HeroTop', heroSocket: 'HeroSocket', heroCell: 'HeroCell', cellWrap: 'Wrap' }
  for (const [k, v] of Object.entries(cellParts('cylindrical'))) out[`cell${CAP(k)}`] = v
  return out
}

export interface ZoomRigOptions { frame?: FrameInsets }

/** The five steps: the car, the floor (body as glass, down to the pack), one module, the cell lifted out, the cell cut open. */
export function zoomRig(opts: ZoomRigOptions = {}) {
  const frame = opts.frame ? { frame: opts.frame } : {}
  const hero = carHero()
  const [hx, hy, hz] = hero.position
  const q = hero.size
  const outside = ['body', 'trim', 'glass', 'roof', 'lamps', 'details']
  const closeUp = ['heroSocket', 'heroCell'] // appear with the close-up; the plain top of the same cell goes (`heroTop`)
  const others = ['modules', 'cells', 'packLid', 'packTray', 'packPlate', 'driveUnit', 'frontEnd', 'chassis', 'pipes', 'wheels', 'plinth', 'cabin', ...outside]
  const carCam = { position: [4.6, 1.9, 5.6] as [number, number, number], target: [0, 0.6, 0] as [number, number, number], fov: 22 }
  const closeCam = { position: [hx + 0.3, hy + 0.3, hz + 0.6] as [number, number, number], target: [hx, hy - 0.03, hz] as [number, number, number], fov: 28 }
  const lift = 0.1
  const cut = { normal: [0, 0, 1] as [number, number, number], at: hz, cap: 'solid' as const }
  const moduleBox: [[number, number, number], [number, number, number]] = [[q.x - q.w / 2, q.y - q.h / 2, q.z - q.d / 2], [q.x + q.w / 2, q.y + q.h / 2 + 0.012, q.z + q.d / 2]]
  return defineRig({
    parts: zoomParts(),
    cameras: { hero: carCam, close: closeCam },
    states: {
      car: { camera: { fit: 'all', from: 'hero', yaw: 38, pitch: 12, margin: 1.0 }, hide: closeUp, ...frame },
      floor: { camera: { fit: ['pack', 'packPlate'], from: 'hero', yaw: 30, pitch: 50, margin: 1.15 }, via: 'dive', ghost: ['body', 'frontEnd', 'chassis'], hide: ['glass', 'roof', ...closeUp, 'trim', 'lamps', 'details', 'packLid', 'wheels', 'driveUnit', 'pipes', 'cabin', 'plinth'], ...frame },
      module: { camera: { fit: 'all', box: moduleBox, from: 'hero', yaw: 28, pitch: 38, margin: 1.05 }, via: 'dive', hide: [...others, 'heroTop'], ...frame },
      cell: { camera: { fit: 'all', box: [[hx - 0.012, hy - 0.004, hz - 0.012], [hx + 0.012, hy + lift + 0.004, hz + 0.012]], from: 'close', yaw: 20, pitch: 16, margin: 1.1 }, hide: [...others, 'heroTop'], move: { heroCell: [0, lift, 0] }, ...frame },
      inside: { camera: { fit: 'all', box: [[hx - 0.012, hy + lift - HEIGHT, hz - 0.012], [hx + 0.012, hy + lift + 0.004, hz + 0.012]], from: 'close', yaw: 4, pitch: 8, margin: 1.12 }, hide: [...others, 'heroTop', 'heroModule', 'heroCells', 'heroSocket'], move: { heroCell: [0, lift, 0] }, cut, ...frame },
    },
  })
}
