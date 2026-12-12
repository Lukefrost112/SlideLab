// Public API of the 3D track. Decks import everything from 'slidelab'.
export { Scene } from './Scene.tsx'
export type { SceneProps } from './Scene.tsx'
export { Rig } from './Rig.tsx'
export type { RigProps, StateRef } from './Rig.tsx'
export { PartLabel } from './PartLabel.tsx'
export type { PartLabelProps } from './PartLabel.tsx'
export { defineRig } from './rig/resolve.ts'
export type {
  RigDef, StateDef, CameraShot, CameraFit, ExplodeSpec, CutSpec, HeatSpec, HeatField, JointDef, PartMap, RampName, Vec3 as RigVec3,
} from './rig/types.ts'
export { makeMaterial, MATERIAL_NAMES } from './look/materials.ts'
export type { MaterialName, MaterialOptions } from './look/materials.ts'
export { LIGHTING_NAMES } from './look/lighting.ts'
export type { LightingName } from './look/lighting.ts'
export { RAMPS, rampCss, rampColor } from './look/ramps.ts'
export { roundedBox, extrude, lathe, cylinder, sleeve, tube, bolt, boltCircle, boltRect, instances, merge, place, rectShape, frameShape, withHoles } from './blocks.ts'
export { buildBatteryPack, batteryPackParts, defaultPack, packLayout } from './models/battery-pack.ts'
export type { PackParams, PackLayout } from './models/battery-pack.ts'
