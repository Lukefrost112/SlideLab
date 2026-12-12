import type { ReactNode } from 'react'
import { Reveal } from 'slidelab'

/** One thing per step, all in the same place: each child is shown from its own step until the next child's step. */
export function Swap(props: { items: { at: string; node: ReactNode }[]; from?: { x?: number; y?: number } }) {
  return (
    <div className="sc-swap">
      {props.items.map((it, i) => (
        <Reveal key={it.at} at={it.at} until={props.items[i + 1]?.at} from={props.from ?? { y: 20 }}>
          {it.node}
        </Reveal>
      ))}
    </div>
  )
}
