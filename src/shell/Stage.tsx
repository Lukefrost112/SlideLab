import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { findDeck } from '../core/registry.ts'
import { StageScaleContext } from '../core/preview.ts'

export const STAGE_W = 1920
export const STAGE_H = 1080

/** The fixed 1920x1080 slide area, scaled with CSS. Slides never see the scale. */
export function Stage(props: { deck: string; scale: number; children: ReactNode }) {
  return (
    <div className="stage" data-deck={props.deck} data-theme={findDeck(props.deck)?.def.theme ?? 'signal'} style={{ transform: `scale(${props.scale})` }}>
      <StageScaleContext.Provider value={props.scale}>{props.children}</StageScaleContext.Provider>
    </div>
  )
}

/** Fills the window and centres the stage at the largest scale that fits. */
export function FitStage(props: { deck: string; children: ReactNode; still?: boolean }) {
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight })
  useEffect(() => {
    const on = () => setSize({ w: innerWidth, h: innerHeight })
    addEventListener('resize', on)
    return () => removeEventListener('resize', on)
  }, [])
  // Still mode is always 1:1 so pixels in screenshots are stage pixels.
  const scale = props.still ? 1 : Math.min(size.w / STAGE_W, size.h / STAGE_H)
  const offset = props.still ? { left: 0, top: 0 } : { left: (size.w - STAGE_W * scale) / 2, top: (size.h - STAGE_H * scale) / 2 }
  return (
    <div className="viewport">
      <div className="stage-pos" style={offset}>
        <Stage deck={props.deck} scale={scale}>
          {props.children}
        </Stage>
      </div>
    </div>
  )
}
