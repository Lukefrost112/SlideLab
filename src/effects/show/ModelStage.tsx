import type { ReactElement, ReactNode } from 'react'
import { Particles } from '../Particles.tsx'
import type { ParticlesProps } from '../Particles.tsx'

// A model made of dots with text or any other element between its front and back: the dots in front of the plane draw over
// the text, the dots behind it draw under it, so as the model turns, its parts pass in front of and behind the words.
// Two copies of the same deterministic cloud are drawn, one sliced each way; nothing else is shared or synchronised.

export interface ModelStageProps extends Omit<ParticlesProps, 'slice'> {
  /** What sits between the back and the front of the model: a big word, a line, a picture. */
  children?: ReactNode
}

export function ModelStage(props: ModelStageProps): ReactElement {
  const { children, ...rest } = props
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Particles {...rest} slice="behind" play={false} />
      {children}
      <Particles {...rest} slice="front" />
    </div>
  )
}
