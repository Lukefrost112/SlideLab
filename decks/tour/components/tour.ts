import type { SlideDef } from 'slidelab'
import { LIST } from './list.ts'
import type { TourId } from './list.ts'

/** A demo slide as a stop of the tour: the same slide, with the tour's label around it. */
export function stop(id: TourId, slide: SlideDef): SlideDef {
  const entry = LIST.find((x) => x.id === id)!
  const tone = slide.master ? slide.master.tone : undefined
  return { ...slide, title: entry.name, master: { section: entry.topic, ...(tone ? { tone } : {}) } }
}
