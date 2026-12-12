import { batteryPackParts, defaultPack, defineRig, packLayout } from 'slidelab'
import type { HeatField } from 'slidelab'

// One rig for the whole deck. Cameras are named shots; states say what the model does in each step.
export const L = packLayout(defaultPack)
export const TEMPERATURE = { range: [25, 55] as [number, number], ramp: 'thermal' as const, unit: '°C' }
export const COOLANT = { range: [22, 38] as [number, number], ramp: 'coolant' as const }

/** Cell temperatures: warmer toward the outlet end, hot spots in the middle modules, cooler near the plate. */
const field: HeatField = {
  base: 28,
  axis: { dir: [1, 0, 0], from: -0.8, to: 0.8, low: 0, high: 6 },
  spots: [
    { at: [-0.1, L.y.cellsTop, L.rowCentre(0)], radius: 0.22, value: 9 },
    { at: [0.28, L.y.cellsTop, L.rowCentre(1)], radius: 0.2, value: 11 },
    { at: [-0.45, L.y.cellsTop, L.rowCentre(1)], radius: 0.16, value: 5 },
  ],
}

const outside = ['lid', 'seal', 'bolts', 'ventValve']

const place = { shift: [-0.17, 0.02] as [number, number] } // leaves the left of the picture for the title and the labels

export const pack = defineRig({
  parts: batteryPackParts,
  cameras: {
    hero: { position: [1.2, 1.25, 1.9], target: [0, 0.03, 0], fov: 28 },
    front: { position: [0.45, 1.3, 1.9], target: [0, 0.03, 0], fov: 28 },
    top: { position: [0.35, 2.3, 1.2], target: [0, 0.03, 0], fov: 28 },
  },
  states: {
    assembled: { camera: { fit: 'all', from: 'hero', margin: 1.25, ...place } },
    exploded: { camera: { fit: 'all', from: 'hero', margin: 1.15, ...place }, explode: { axis: 'y', gap: 0.075, stagger: 0.5, follow: { servicePlug: 'tray', coolantPorts: 'coolantPlate' } } },
    cutaway: { camera: { fit: 'all', from: 'front', margin: 1.3, ...place }, cut: { normal: [0, 0, 1], at: L.rowCentre(0), cap: 'solid' } },
    temperatures: {
      hide: outside, focus: 'cells', camera: { fit: 'cells', from: 'top', margin: 1.25, ...place },
      heat: { field, range: TEMPERATURE.range, ramp: TEMPERATURE.ramp },
    },
    coolant: {
      hide: [...outside, 'modules', 'busbars', 'electronics'], ghost: ['tray', 'coolantPlate'],
      camera: { fit: ['coolantPlate'], from: 'top', margin: 1.3, ...place },
    },
  },
})

/** The coolant route inside the plate: four passes along the pack, in at one port and out at the other. */
const lane = 0.14
const x0 = -L.outerX / 2 + 0.05
const x1 = L.outerX / 2 - 0.05
const y = 0.006
export const coolantRoute: [number, number, number][] = (() => {
  const zs = [-5, -3, -1, 1, 3, 5].map((k) => (k * lane) / 2)
  const route: [number, number, number][] = [[-L.outerX / 2 - 0.06, y, zs[0]!]]
  zs.forEach((z, i) => {
    const [from, to] = i % 2 === 0 ? [x0, x1] : [x1, x0]
    route.push([from, y, z], [to, y, z])
  })
  route.push([-L.outerX / 2 - 0.06, y, zs[5]!])
  return route
})()
