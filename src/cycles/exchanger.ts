// A heat exchanger between two streams that do not mix, solved with the effectiveness-NTU method, with the temperature of both streams
// along the length. Constant heat capacity rates and a constant overall conductance UA along the length. No pressure drop, no phase change
// (a boiling or condensing stream has an infinite capacity rate: give it a very large C).

export type Arrangement = 'counter' | 'parallel'

export interface ExchangerInput {
  /** Hot stream: inlet temperature (any consistent unit, degC here) and capacity rate C = mass flow times cp, W/K. */
  hot: { T: number; C: number }
  cold: { T: number; C: number }
  /** Overall conductance (U times the area), W/K. */
  UA: number
  /** `counter` (the streams run in opposite directions; default) or `parallel`. */
  arrangement?: Arrangement
}

export interface ExchangerPoint { x: number; hot: number; cold: number }

export interface Exchanger {
  input: Required<ExchangerInput>
  /** Heat passed from hot to cold, W. */
  heat: number
  /** Share of the largest possible heat transfer, Cmin (Thot in - Tcold in). */
  effectiveness: number
  NTU: number
  hotOut: number
  coldOut: number
  /** Log-mean temperature difference, K. UA times it is the heat. */
  lmtd: number
  /** Temperatures along the length, x from 0 (hot inlet) to 1. Hot runs towards x = 1; the cold stream comes the other way in a counterflow exchanger. */
  profile: ExchangerPoint[]
  /** Largest departure from energy balance along the profile, relative to the heat. */
  residual: number
}

export function exchanger(input: ExchangerInput, samples = 60): Exchanger {
  const arrangement = input.arrangement ?? 'counter'
  const { hot, cold, UA } = input
  const bad = (name: string, v: number, ok: boolean) => { if (!Number.isFinite(v) || !ok) throw new RangeError(`Heat exchanger: ${name} is ${v}, which is not allowed`) }
  bad('hot capacity rate C', hot.C, hot.C > 0)
  bad('cold capacity rate C', cold.C, cold.C > 0)
  bad('UA', UA, UA > 0)
  bad('hot inlet temperature', hot.T, true)
  bad('cold inlet temperature', cold.T, true)
  if (!(hot.T > cold.T)) throw new RangeError(`Heat exchanger: the hot stream (${hot.T}) must be hotter than the cold stream (${cold.T}) at its inlet, or heat flows the other way`)
  const Cmin = Math.min(hot.C, cold.C), Cmax = Math.max(hot.C, cold.C), Cr = Cmin / Cmax, NTU = UA / Cmin
  let eps: number
  if (arrangement === 'parallel') eps = (1 - Math.exp(-NTU * (1 + Cr))) / (1 + Cr)
  else eps = Math.abs(1 - Cr) < 1e-9 ? NTU / (1 + NTU) : (1 - Math.exp(-NTU * (1 - Cr))) / (1 - Cr * Math.exp(-NTU * (1 - Cr)))
  const heat = eps * Cmin * (hot.T - cold.T)
  const hotOut = hot.T - heat / hot.C
  const coldOut = cold.T + heat / cold.C
  // temperature difference at the two ends
  const d0 = hot.T - (arrangement === 'counter' ? coldOut : cold.T) // at x = 0, where the hot stream enters
  const d1 = hotOut - (arrangement === 'counter' ? cold.T : coldOut) // at x = 1
  const lmtd = Math.abs(d0 - d1) < 1e-9 * Math.abs(d0) ? d0 : (d0 - d1) / Math.log(d0 / d1)
  // along x: dT/dx of each stream is minus (UA / C) times the local difference (for the cold stream in a counterflow, it is cooler towards x = 1 and warmer towards x = 0 as it runs backwards)
  // so the difference follows d(x) = d0 exp(-k x) with k = UA (1/Ch - 1/Cc) for counter and UA (1/Ch + 1/Cc) for parallel flow.
  const k = arrangement === 'counter' ? UA * (1 / hot.C - 1 / cold.C) : UA * (1 / hot.C + 1 / cold.C)
  const dAt = (x: number) => d0 * Math.exp(-k * x)
  const integral = (x: number) => (Math.abs(k) < 1e-12 ? d0 * x : (d0 * (1 - Math.exp(-k * x))) / k) // of d from 0 to x
  const profile: ExchangerPoint[] = []
  let residual = 0
  for (let i = 0; i <= samples; i++) {
    const x = i / samples
    const h = hot.T - (UA / hot.C) * integral(x)
    const c = h - dAt(x)
    profile.push({ x, hot: h, cold: c })
    // energy balance of the part up to x: what the hot stream gave equals what the cold stream gained there
    const gave = hot.C * (hot.T - h)
    const gained = arrangement === 'counter' ? cold.C * (coldOut - c) : cold.C * (c - cold.T)
    residual = Math.max(residual, Math.abs(gave - gained) / heat)
  }
  return { input: { hot, cold, UA, arrangement }, heat, effectiveness: eps, NTU, hotOut, coldOut, lmtd, profile, residual }
}
