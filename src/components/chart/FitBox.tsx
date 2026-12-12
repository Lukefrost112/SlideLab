import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

/**
 * Gives its children a size in stage pixels: the one passed in, or what the layout leaves for the box.
 * Sizes come from the layout, not from time, so every render at the same layout is the same picture.
 */
export function FitBox(props: { width?: number; height?: number; children: (w: number, h: number) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<{ w: number; h: number } | null>(null)
  const fixed = props.width !== undefined && props.height !== undefined
  useLayoutEffect(() => {
    if (fixed || !box.current) return
    const el = box.current
    const measure = () => setFit((f) => (f && f.w === el.clientWidth && f.h === el.clientHeight ? f : { w: el.clientWidth, h: el.clientHeight }))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [fixed])
  if (fixed) return <>{props.children(props.width!, props.height!)}</>
  return (
    <div ref={box} className="sl-plot-box" style={{ width: props.width, height: props.height }}>
      {fit && fit.w > 0 && fit.h > 0 && props.children(props.width ?? fit.w, props.height ?? fit.h)}
    </div>
  )
}
