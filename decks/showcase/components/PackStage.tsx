import { useStep } from 'slidelab'

// PLACEHOLDER FOR THE 3D PACK. Slides 1, 4, 5 and 6 all draw this one box. When the 3D track is merged, replace the body of this
// component with the <Scene> and <Rig> (one rig, one state per step: see `states` on each slide) and nothing else on the slides changes.
// The box is the area the pack should fill; text and labels on the slides are laid out around it.

export interface PackStageProps {
  left: number
  top: number
  width: number
  height: number
  /** The rig state for each step (a step missing from the map keeps the one before it). */
  states: Record<string, string>
  /** Part labels this step will have in 3D, for the layout. */
  note?: string
}

export function PackStage(props: PackStageProps) {
  const step = useStep()
  let state = Object.values(props.states)[0] ?? ''
  for (const [id, s] of Object.entries(props.states)) if (step.reached(id)) state = s
  return (
    <div
      className="sc-abs"
      data-placeholder="3d-pack"
      style={{ left: props.left, top: props.top, width: props.width, height: props.height, border: '3px dashed var(--color-grid)', display: 'grid', justifyItems: 'end', alignContent: 'start', padding: '40px 48px', gap: 10, textAlign: 'right', color: 'var(--color-muted)' }}
    >
      <p className="sc-label" style={{ margin: 0 }}>3D placeholder: battery pack</p>
      <p className="sc-p" style={{ margin: 0, color: 'var(--color-fg)', fontWeight: 700 }}>State: {state}</p>
      {props.note && <p className="sc-small" style={{ margin: 0, maxWidth: props.width - 80 }}>{props.note}</p>}
    </div>
  )
}
