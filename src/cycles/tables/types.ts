// Shape of the generated tables (see lab/data/make-tables.py). Units in the tables: kPa, K, kJ/kg, kJ/(kg K), m3/kg.
export interface FluidTable {
  id: string
  /** CoolProp's name for the fluid */
  name: string
  /** critical temperature (K), critical pressure (kPa), molar mass (g/mol) */
  tc: number
  pc: number
  M: number
  /** lowest temperature in the tables (K), pressure there (kPa), highest pressure of the single-phase tables (kPa) */
  tlo: number
  plo: number
  ptop: number
  crit: { T: number; p: number; h: number; s: number; v: number }
  /** saturation line on a temperature grid: p kPa, liquid and vapour h, s, v */
  sat: { T: number[]; p: number[]; hf: number[]; hg: number[]; sf: number[]; sg: number[]; vf: number[]; vg: number[] }
  /** ln(p / Pa) grid and the saturation temperature at each node */
  lnp: number[]
  tsat: number[]
  /** superheat and (negative) subcooling grids in K */
  dtv: number[]
  dtl: number[]
  /** [pressure row][dT column] */
  vap: { h: number[][]; s: number[][]; v: number[][] }
  liq: { h: number[][]; s: number[][]; v: number[][] }
}
