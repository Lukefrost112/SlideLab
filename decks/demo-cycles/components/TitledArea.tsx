import type { ReactNode } from 'react'
import { Slide, Title } from 'slidelab'
import { SampleNote } from './Sample.tsx'

/** A slide whose whole area belongs to a picture, under one line that says what the slide is about. */
export function TitledArea(props: { title: ReactNode; children: ReactNode; columns?: string; note?: string }) {
  return (
    <Slide bleed>
      <div style={{ position: 'absolute', inset: '124px 64px 100px', display: 'flex', flexDirection: 'column', gap: 28 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 32, flex: 'none', paddingLeft: 48 }}>
          <Title size="heading">{props.title}</Title>
          {props.note && <SampleNote>{props.note}</SampleNote>}
        </div>
        <div style={{ position: 'relative', flex: 1, minHeight: 0, display: props.columns ? 'grid' : 'block', paddingLeft: props.columns ? 48 : 0, gridTemplateColumns: props.columns, gridTemplateRows: props.columns ? 'minmax(0,1fr)' : undefined, gap: 24 }}>{props.children}</div>
      </div>
    </Slide>
  )
}
