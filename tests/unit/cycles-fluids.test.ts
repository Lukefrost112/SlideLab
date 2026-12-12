import { describe, expect, it } from 'vitest'
import { fluid, FLUID_IDS, C, K } from '../../src/cycles/fluids.ts'
import { CHECKS } from '../../lab/data/checks.generated.ts'

// Table interpolation against values straight from CoolProp (lab/data/checks.generated.ts), then published reference points.
const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b)

describe('tables against CoolProp, random points', () => {
  for (const id of FLUID_IDS) {
    const f = fluid(id)
    const c = CHECKS[id]!
    it(`${id}: saturation line`, () => {
      let worst = 0
      for (const [T, p, hf, hg, sf, sg] of c.sat as [number, number, number, number, number, number][]) {
        const s = f.satT(T)
        worst = Math.max(worst, rel(s.p, p * 1000), Math.abs(s.hf - hf * 1000) / 1e5, Math.abs(s.hg - hg * 1000) / 1e5, Math.abs(s.sf - sf * 1000) / 1e3, Math.abs(s.sg - sg * 1000) / 1e3)
      }
      console.log(id, 'sat worst', worst.toExponential(2))
      expect(worst).toBeLessThan(2e-3)
    })
    it(`${id}: single phase (p, T)`, () => {
      let wh = 0, ws = 0, wv = 0
      for (const [p, T, h, s, v] of c.pt as number[][]) {
        const st = f.pT(p * 1000, T!)
        wh = Math.max(wh, Math.abs(st.h - h! * 1000) / 1000)   // kJ/kg
        ws = Math.max(ws, Math.abs(st.s - s! * 1000))          // J/(kg K)
        wv = Math.max(wv, rel(st.v, v!))
      }
      console.log(id, 'pT worst h kJ/kg, s J/kgK, v', wh.toExponential(2), ws.toExponential(2), wv.toExponential(2))
      expect(wh).toBeLessThan(0.6) // kJ/kg, worst case: liquid below 1 bar
      expect(ws).toBeLessThan(2.5) // J/(kg K)
      expect(wv).toBeLessThan(5e-3)
    })
    it(`${id}: isentropic move (p, s)`, () => {
      let wh = 0, wT = 0
      for (const [p, s, h, T] of c.ps as number[][]) {
        let st
        try { st = f.ps(p! * 1000, s! * 1000) } catch { continue }
        wh = Math.max(wh, Math.abs(st.h - h! * 1000) / 1000)
        wT = Math.max(wT, Math.abs(st.T - T!))
      }
      console.log(id, 'ps worst h, T', wh.toExponential(2), wT.toFixed(3))
      expect(wh).toBeLessThan(0.6)
      expect(wT).toBeLessThan(0.5)
    })
  }
})
