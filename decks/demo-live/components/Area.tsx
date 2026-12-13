import type { ReactNode } from 'react'
import { Slide, Title } from 'slidelab'
import { SampleNote } from './Sample.tsx'

/**
 * A slide whose whole area belongs to a picture, under one line that says what the slide is about.
 * The bottom right corner (520 x 90 px of the stage) stays empty: another deck puts a label there.
 */
export function Area(props: { title: ReactNode; children: ReactNode; note?: string }) {
  return (
    <Slide bleed>
      <div style={{ position: 'absolute', inset: '110px 64px 100px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ flex: 'none', paddingLeft: 48, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 32 }}>
          <Title size="heading">{props.title}</Title>
          {props.note && <div style={{ maxWidth: 640 }}><SampleNote>{props.note}</SampleNote></div>}
        </div>
        <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>{props.children}</div>
      </div>
    </Slide>
  )
}
