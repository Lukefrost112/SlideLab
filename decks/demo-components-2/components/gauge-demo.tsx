import { Gauge, Slide, Title } from 'slidelab'
import { Sample } from './Sample.tsx'

export function GaugeDemo() {
  return (
    <Slide>
      <Title size="heading">The cooling keeps the cell where it is happy</Title>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <Gauge
          title="Cell temperature dial from 0 to 80 degrees"
          unit="°C"
          bands={[
            { from: 0, to: 15, label: 'Cold' },
            { from: 15, to: 35, label: 'Ideal', color: 'series-3' },
            { from: 35, to: 60, label: 'Hot' },
            { from: 60, to: 80, label: 'Dangerous' },
          ]}
          target={25}
          targetLabel="aim"
          value={{ idle: 24, drive: 31, fast: 46, fault: 71 }}
        />
      </div>
      <Sample>invented temperatures</Sample>
    </Slide>
  )
}
