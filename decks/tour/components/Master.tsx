import type { MasterProps } from 'slidelab'
import { LIST } from './list.ts'

/** The label on every stop: the number to say, the name, the topic. */
export function TourMaster(p: MasterProps) {
  const i = LIST.findIndex((x) => x.name === p.title)
  if (i < 0) return null
  return (
    <div className="tour-tag">
      <span className="tour-topic">{p.section}</span>
      <span className="tour-name">{p.title}</span>
      <b className="sl-num">{i + 1}</b>
    </div>
  )
}
