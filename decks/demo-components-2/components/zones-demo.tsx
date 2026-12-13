import { Slide, Title, Zones } from 'slidelab'
import { CellState } from './CellState.tsx'
import { Sample } from './Sample.tsx'

export function ZonesDemo() {
  return (
    <Slide>
      <Title size="heading">A cell has a narrow range where it is happy</Title>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <Zones
          title="Cell temperature in four ranges: too cold, ideal, too hot, runaway"
          unit="°C"
          zones={[
            { from: -10, to: 15, label: 'Too cold', note: 'Slow, and it can be damaged', picture: <CellState kind="cold" /> },
            { from: 15, to: 35, label: 'Ideal', note: 'Full power, long life', picture: <CellState kind="ideal" /> },
            { from: 35, to: 60, label: 'Too hot', note: 'It ages faster', picture: <CellState kind="hot" /> },
            { from: 60, to: 90, label: 'Runaway', note: 'The heat feeds itself', picture: <CellState kind="runaway" /> },
          ]}
          marker={{ rest: 25, warm: 48, loss: 78 }}
        />
      </div>
      <Sample>invented ranges</Sample>
    </Slide>
  )
}
