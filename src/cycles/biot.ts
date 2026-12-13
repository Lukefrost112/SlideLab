// A slab with uniform heat generation, cooled on both faces: the exact steady temperature profile and the Biot number.
//
// The slab is 2L thick; L is the HALF thickness (the distance from the middle to a face). x is measured from the middle, -L to L.
//   steady, uniform generation q''' (W/m3), conductivity k (W/m K), faces cooled with h (W/m2 K) towards the fluid at T_f:
//   T(x)   = T_f + q''' L / h + q''' (L^2 - x^2) / (2 k)
//   T_face = T_f + q''' L / h                  (all the heat made per area, q''' L, leaves through the face: q''' L = h (T_face - T_f))
//   T_mid  = T_face + q''' L^2 / (2 k)
//   Bi     = h L / k                           with L the half thickness (the length that heat has to travel to get out)
//   T_mid - T_face  :  T_face - T_f  =  Bi / 2
// So below Bi = 0.1 the middle is less than 5 % of the face-to-fluid difference hotter than the face: one temperature describes the slab.
// Leaves out: heat flow along the plate (edges), k that differs along and across the layers, h that varies over the face, time.

export interface SlabInput {
  /** Half thickness L, mm. */
  halfThicknessMm: number
  /** Conductivity across the thickness, W/(m K). */
  k: number
  /** Heat transfer coefficient at the faces, W/(m2 K). */
  h: number
  /** Heat generated per volume, W/m3. */
  qGen: number
  /** Temperature of the cooling fluid, degC. */
  fluidC: number
}

export const BIOT_LIMIT = 0.1

export interface SlabResult {
  input: SlabInput
  Bi: number
  faceC: number
  midC: number
  /** middle minus face, K */
  midRise: number
  /** face minus fluid, K */
  faceRise: number
  verdict: 'uniform' | 'gradient'
  /** The profile from the middle to a face: x in mm, T in degC. Mirror it for the other half. */
  profile: [number, number][]
}

export class BiotError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BiotError'
  }
}

export function slab(input: SlabInput, samples = 40): SlabResult {
  for (const [name, v] of Object.entries({ halfThicknessMm: input.halfThicknessMm, k: input.k, h: input.h })) if (!(v > 0) || !Number.isFinite(v)) throw new BiotError(`slab: ${name} must be above zero; got ${v}`)
  if (!(input.qGen >= 0) || !Number.isFinite(input.qGen)) throw new BiotError(`slab: heat generation must be zero or more; got ${input.qGen} W/m3 (a cooling slab is a different problem)`)
  const L = input.halfThicknessMm / 1000
  const faceRise = (input.qGen * L) / input.h
  const midRise = (input.qGen * L * L) / (2 * input.k)
  const Bi = (input.h * L) / input.k
  const T = (x: number) => input.fluidC + faceRise + (input.qGen * (L * L - x * x)) / (2 * input.k)
  return {
    input, Bi, faceC: input.fluidC + faceRise, midC: input.fluidC + faceRise + midRise, midRise, faceRise,
    verdict: Bi < BIOT_LIMIT ? 'uniform' : 'gradient',
    profile: Array.from({ length: samples + 1 }, (_, i) => { const x = (L * i) / samples; return [x * 1000, T(x)] as [number, number] }),
  }
}
