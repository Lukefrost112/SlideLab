import { Slide, Title, WorkedExample } from 'slidelab'
import { Sample } from './Sample.tsx'

export function WorkedDemo() {
  return (
    <Slide>
      <Title size="heading">How much heat does one cell take up?</Title>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center' }}>
        <WorkedExample
          size="huge"
          formula={String.raw`Q &= {{m}} \cdot {{c}} \cdot {{dT}}`}
          quantities={{
            m: { symbol: 'm', value: 0.045, unit: String.raw`\text{kg}`, at: 'mass', label: 'mass of the cell' },
            c: { symbol: 'c', value: 900, unit: String.raw`\text{J/(kg·K)}`, at: 'heat', label: 'heat it takes per kilogram and degree' },
            dT: { symbol: String.raw`\Delta T`, value: 30, unit: String.raw`\text{K}`, at: 'rise', label: 'how far it warms' },
          }}
          result={{ compute: (v) => v.m! * v.c! * v.dT!, unit: String.raw`\text{J}`, at: 'result', label: 'heat taken up' }}
        />
      </div>
      <Sample>invented values</Sample>
    </Slide>
  )
}
