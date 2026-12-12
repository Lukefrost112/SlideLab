import type { ReactNode } from 'react'
import { Reveal } from 'slidelab'

/** The label that says a number on this slide is invented or rounded. Put it on every slide that has one. */
export function Sample(props: { children?: ReactNode; at?: string; until?: string; style?: React.CSSProperties }) {
  const text = props.children ?? 'Sample data'
  return <div className="sc-sample" style={props.style}>{props.at ? <Reveal at={props.at} until={props.until} from={{ y: 8 }}>{text}</Reveal> : text}</div>
}
