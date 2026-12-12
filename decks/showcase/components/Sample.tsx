import type { ReactNode } from 'react'
import { Reveal } from 'slidelab'

/** The label that says a number on this slide is invented or rounded. Put it on every slide that has one. */
export function Sample(props: { children?: ReactNode; at?: string }) {
  const text = props.children ?? 'Sample data'
  return <div className="sc-sample">{props.at ? <Reveal at={props.at} from={{ y: 8 }}>{text}</Reveal> : text}</div>
}
