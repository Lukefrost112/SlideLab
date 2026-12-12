import { useLayoutEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import type { MasterProps } from 'slidelab'
import { rampGradient } from './ramp.ts'
import { scoreByTitle } from './score.ts'
import { SCALE, yOfTemp } from './scale.ts'
import { useThermoStore } from './thermo.tsx'

// The deck's own master: a slim vertical temperature scale on the left edge with a marker for the temperature
// the current slide is about. The marker follows the lab clock (gsap), so it seeks, settles and reverses like everything else.

const { lo: LO, hi: HI, top: TOP, bottom: BOTTOM } = SCALE
const yOf = (t: number) => yOfTemp(Math.min(HI, Math.max(LO, t)))
const TICKS = [-20, 0, 20, 40, 60, 80]
const two = (n: number) => String(n).padStart(2, '0')

export function Thermometer(p: MasterProps) {
  const store = useThermoStore()
  const fallback = scoreByTitle(p.title)
  const mine = store && store.title === p.title ? store : null
  const target = mine?.temp ?? null
  const band = mine ? mine.band : (fallback && 'band' in fallback ? (fallback.band as [number, number]) : null)

  const [t, setT] = useState<number>(fallback?.temps[0]?.[1] ?? 25)
  const at = useRef(t)
  const seen = useRef(false)
  const tween = useRef<gsap.core.Tween | null>(null)
  useLayoutEffect(() => {
    if (target === null) return
    tween.current?.kill()
    if (!seen.current) {
      // the first value of a page load is not animated
      seen.current = true
      at.current = target
      setT(target)
      return
    }
    const proxy = { v: at.current }
    tween.current = gsap.to(proxy, {
      v: target,
      duration: 1.1,
      ease: 'power3.inOut',
      onUpdate: () => {
        at.current = proxy.v
        setT(proxy.v)
      },
      onComplete: () => {
        at.current = target
        setT(target)
      },
    })
  }, [target])
  useLayoutEffect(() => () => { tween.current?.kill() }, [])

  const y = yOf(t)
  return (
    <>
      <div className="sc-thermo-track" style={{ top: TOP, height: BOTTOM - TOP, background: rampGradient(LO, HI) }} />
      {band && <div className="sc-thermo-band" style={{ top: yOf(band[1]), height: yOf(band[0]) - yOf(band[1]) }} />}
      {TICKS.map((tick) => (
        <div key={tick} className="sc-thermo-tick" style={{ top: yOf(tick) }}>
          <i />
          <span>{tick < 0 ? `−${-tick}` : tick}</span>
        </div>
      ))}
      <div className="sc-thermo-unit" style={{ top: TOP - 52 }}>°C</div>
      <div className="sc-thermo-marker" style={{ top: y }}>
        <b className="sc-num">{Math.round(t) < 0 ? `−${-Math.round(t)}` : Math.round(t)}°</b>
        <svg width="18" height="22" viewBox="0 0 18 22" aria-hidden><path d="M0 0 L18 11 L0 22 Z" fill="currentColor" /></svg>
        <i />
      </div>
      <div className="sc-thermo-page sc-num">
        <b>{two(p.number)}</b> / {two(p.total)}
        <span>{p.section}</span>
      </div>
    </>
  )
}
