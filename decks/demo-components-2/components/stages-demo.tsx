import { Slide, Stages, Title } from 'slidelab'
import { CellState } from './CellState.tsx'
import { Sample } from './Sample.tsx'

// Heat released by a failing cell as it warms (sample numbers: each point is about 2.2 times the one before per 20 degrees).
const CURVE: [number, number][] = [[60, 0.2], [80, 0.5], [100, 1.1], [120, 2.4], [140, 5.3], [160, 12], [180, 26], [200, 58], [220, 128]]

export function StagesDemo() {
  return (
    <Slide>
      <Title size="heading">Each stage releases more heat than the last</Title>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <Stages
          title="Four stages of a cell failing, from 60 to 220 degrees, and the heat each releases"
          unit="°C"
          axisNote="Temperatures are invented for this example"
          end={220}
          stages={[
            { from: 60, label: 'Film breaks', note: 'Protective layer lets go', picture: <CellState kind="hot" />, at: 'onset' },
            { from: 100, label: 'Venting', note: 'Gas pushes out', picture: <CellState kind="vent" />, at: 'venting' },
            { from: 140, label: 'Runaway', note: 'It heats itself', picture: <CellState kind="runaway" />, at: 'runaway' },
            { from: 180, label: 'Spreads', note: 'Neighbours follow', picture: <CellState kind="spread" />, at: 'spreads' },
          ]}
          curve={{ points: CURVE, label: 'Heat released', unit: 'kW', reveal: { onset: 100, venting: 140, runaway: 180, spreads: 220 } }}
        />
      </div>
      <Sample>invented numbers</Sample>
    </Slide>
  )
}
