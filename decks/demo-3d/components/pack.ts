import { batteryPackParts, defineRig } from 'slidelab'

// One rig for the whole deck. Cameras are named shots; states say what the model does in each step.
export const pack = defineRig({
  parts: batteryPackParts,
  cameras: {
    hero: { position: [1.55, 1.05, 1.75], target: [0, 0.03, 0], fov: 28 },
  },
  states: {
    assembled: { camera: { fit: 'all', from: 'hero', margin: 1.25 } },
    exploded: { camera: { fit: 'all', from: 'hero' }, explode: { axis: 'y', gap: 0.07, stagger: 0.5, follow: { servicePlug: 'tray', coolantPorts: 'coolantPlate' } } },
  },
})
