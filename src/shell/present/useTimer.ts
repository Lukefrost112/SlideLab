import { useEffect, useRef, useState } from 'react'
import { freshTimer, startTimer, tick } from './timer.ts'
import type { TimerState } from './timer.ts'

const loadTimer = (deck: string): TimerState => {
  try {
    const t = JSON.parse(localStorage.getItem(`slidelab.timer.${deck}`) ?? 'null') as TimerState | null
    return t && typeof t.carried === 'number' ? { ...freshTimer(), ...t, running: false } : freshTimer() // after a reload the clock waits for a click
  } catch {
    return freshTimer()
  }
}

/** The talk clock of the presenter window and of a paired device: ticks each second, remembers itself, starts with the first move. */
export function useTalkTimer(deck: string, slide: string, step: string) {
  const [timer, setTimer] = useState(() => loadTimer(deck))
  const [target, setTargetState] = useState(() => localStorage.getItem(`slidelab.target.${deck}`) ?? '')
  const [now, setNow] = useState(() => new Date())
  const slideRef = useRef(slide)
  slideRef.current = slide
  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date())
      setTimer((t) => tick(t, Date.now(), slideRef.current))
    }, 1000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem(`slidelab.timer.${deck}`, JSON.stringify(timer))
    } catch {
      /* ignore */
    }
  }, [timer, deck])
  // The first move away from the start begins the clock, if nobody has pressed Start.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    setTimer((t) => (!t.running && t.carried === 0 ? startTimer(t, Date.now()) : t))
  }, [slide, step])
  const setTarget = (v: string) => {
    const clean = v.replace(/[^\d.]/g, '')
    setTargetState(clean)
    localStorage.setItem(`slidelab.target.${deck}`, clean)
  }
  return { timer, setTimer, target, setTarget, now }
}
