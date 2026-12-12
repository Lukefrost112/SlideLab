import type { ReactNode } from 'react'
import { useMotion, useStep, useStepValue } from 'slidelab'

/** One text per step in the same place, for a slide whose model moves. The old text leaves quickly; the new one comes in after the camera has started to move, so words and picture never change at the same instant. */
export function Headlines(props: { items: { at: string; node: ReactNode }[] }) {
  return (
    <div style={{ display: 'grid' }}>
      {props.items.map((it, i) => (
        <One key={it.at} at={it.at} until={props.items[i + 1]?.at}>{it.node}</One>
      ))}
    </div>
  )
}

function One(props: { at: string; until?: string; children: ReactNode }) {
  const step = useStep()
  const on = step.reached(props.at) && !(props.until && step.reached(props.until)) ? 1 : 0
  const shown = useMotion(useStepValue({ [step.id]: on }, { duration: on ? 0.6 : 0.16, delay: on ? 0.9 : 0 }))
  return (
    <div style={{ gridArea: '1 / 1', opacity: shown, transform: `translateY(${14 * (1 - shown)}px)`, visibility: shown === 0 ? 'hidden' : undefined }}>
      {props.children}
    </div>
  )
}
