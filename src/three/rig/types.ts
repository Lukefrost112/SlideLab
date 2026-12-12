// The vocabulary of a rig: named parts, named states, and the flat numbers a state resolves to.
// Nothing here touches three.js, so all of it can be resolved and tested without a browser.

export type Vec3 = [number, number, number]
export interface Bounds { min: Vec3; max: Vec3 }

export type Axis = 'x' | 'y' | 'z'
export const RAMP_NAMES = ['thermal', 'coolant', 'viridis', 'diverging'] as const
export type RampName = (typeof RAMP_NAMES)[number]

/** A temperature (or any scalar) in space: a base value, a gradient along a direction, and soft hot or cold spots (each adds `value` at its centre). At most 8 spots. */
export interface HeatField {
  base?: number
  axis?: { dir: Vec3; from: number; to: number; low: number; high: number }
  spots?: { at: Vec3; radius: number; value: number }[]
}
export const MAX_SPOTS = 8

export interface CameraShot { position: Vec3; target: Vec3; fov?: number }
/** A camera that frames parts by itself. `from` is the shot (or angles, degrees) whose viewing direction it keeps. */
export interface CameraFit {
  fit: 'all' | string | string[]
  /** Frame this box (two corners, in the model's own coordinates) instead of whole parts: a close-up of a region. */
  box?: [Vec3, Vec3]
  from?: string
  yaw?: number
  pitch?: number
  margin?: number // 1 = touching the frame, default 1.12
  shift?: [number, number] // move the model on screen, in fractions of the frame (x right, y up)
}
export type CameraRef = string | CameraFit

/**
 * The way the camera travels INTO a state, when it is not a straight blend:
 * `lift`: it rises (pitch up, a little farther out) in the middle of the move and settles down again, to go over something;
 * `dive`: it climbs and backs off first, then drops steeply onto the target;
 * `under`: it swings below the horizon and orbits the model there, looking up, and ends at the target's own angle.
 * Every one of them is exact at both ends. `amount` is the height of the rise in degrees (below the horizon for `under`), `turn` the angle of the orbit in degrees (`under` only; at least that much, ending on the target's yaw).
 */
export type CameraPath = 'lift' | 'dive' | 'under' | { kind: 'lift' | 'dive' | 'under'; amount?: number; turn?: number }
export interface CameraVia { kind: 'lift' | 'dive' | 'under'; amount: number; turn: number } // amount and turn in radians

export interface ExplodeSpec {
  axis?: Axis // default 'y'
  gap?: number // clear distance between layers (default 0.1)
  radial?: number // extra spread across the other two axes, as a fraction of each part's distance from the centre
  offsets?: Record<string, Vec3> // explicit moves, added on top
  parts?: string[] // which parts take part (default: every top-level part)
  order?: string[] // bottom-to-top assembly order, overrides the position along the axis
  stagger?: number // 0..0.8: how much of the move is spent waiting for the parts before it
  follow?: Record<string, string> // parts that stay attached to another part: { servicePlug: 'tray' }
  guides?: boolean // thin lines back to where each part came from (default true)
}
export interface CutSpec {
  normal: Vec3 // points toward the side that is removed
  at: number // position of the plane along the normal
  except?: string[] // parts that stay whole
  cap?: 'solid' | 'hatch'
}
export interface HeatSpec {
  field?: HeatField
  parts?: Record<string, number> // a number per part instead of (or over) the field
  range: [number, number]
  ramp?: RampName | string[] // a name, or your own colours cold to hot (hex, or CSS variables)
}

export type NameList = string | string[]
export interface StateDef {
  camera?: CameraRef
  explode?: ExplodeSpec
  /** The part of the picture the model may use in this state (added to / replacing the Scene's `frame`). It moves with the camera between states. */
  frame?: FrameInsets
  /** How the camera gets here from another state (see `CameraPath`). Default: a straight, eased blend. */
  via?: CameraPath
  cut?: CutSpec
  heat?: HeatSpec
  /** Named numbers a material can read (a liquid fraction, a charge level): they tween with the state. A state that does not name one leaves it at 0. */
  params?: Record<string, number>
  show?: NameList // '*' means every part
  hide?: NameList
  ghost?: NameList
  focus?: NameList // these stay, the rest turn ghost, and (without a camera) the camera frames them
  move?: Record<string, Vec3>
  turn?: Record<string, Vec3> // degrees
  scale?: Record<string, number>
  spin?: Record<string, { axis?: Axis; rpm: number }>
  joint?: Record<string, number> // 0..1 along the joint's range
}

export interface JointDef { part: string; axis: Vec3; kind: 'slide' | 'turn'; range: [number, number] } // turn range in degrees
/** Friendly name -> node name, several, or a family: `{ each: 'Module_*' }` gives `name` (all) and `name.1`, `name.2`... (one each). */
export type PartMap = Record<string, string | string[] | { each: string }>
export interface RigDef<S extends string = string> {
  parts: PartMap
  cameras: Record<string, CameraShot>
  states: Record<S, StateDef>
  joints?: Record<string, JointDef>
  duration?: number // seconds for a move between states (default 1.4)
}

// ---- what a state resolves to ----

export interface PartValues {
  offset: Vec3
  turn: Vec3 // radians
  scale: number
  show: number // 0 hidden .. 1 shown
  ghost: number // 0 solid .. 1 see-through
  heat: number // NaN: follow the field
  cut: number // 1: the section plane cuts it, 0: it stays whole
  spin: { rpm: number; axis: Axis }
  rank: number // 0..1 position in the explode order, for staggering
}

export interface CameraFrame { target: Vec3; yaw: number; pitch: number; dist: number; fov: number; shift: [number, number] }
export interface CutFrame { active: boolean; normal: Vec3; at: number; cap: 'solid' | 'hatch' } // at is NaN when inactive
export interface HeatFrame { amount: number; range: [number, number]; ramp: RampName | string[]; field: Required<HeatField> } // amount: 0 no colour .. 1 full
/** How an explode stacks the parts along its axis (rest positions): lets a blend keep them from passing through each other. */
export interface Stack {
  axis: 0 | 1 | 2
  layers: { members: string[]; lo: number; hi: number }[] // bottom to top
  follow: Record<string, string> // part that rides on another part
}
export interface Frame {
  parts: Record<string, PartValues>
  camera: CameraFrame
  cut: CutFrame
  heat: HeatFrame
  guides: number // 0 or 1
  stagger: number // 0..0.8, from the explode spec
  stack?: Stack // present when the state explodes
  frame?: FrameInsets // the part of the picture the model was framed in
  params?: Record<string, number> // see StateDef.params
  via?: CameraVia // see StateDef.via
}

/** What the resolver needs to know about the model. */
export interface PartInfo {
  name: string
  bounds: Bounds
  parent: string | null // nearest ancestor part (nested levels)
  family?: string // set on `name.N` members of an `each` family
}

/** Parts of the stage kept free for text, as fractions of its width and height. The model is framed inside what is left. */
export interface FrameInsets { left?: number; right?: number; top?: number; bottom?: number }
