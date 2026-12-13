import { PhasePlot, Slide, Title } from 'slidelab'
import { Sample } from './Sample.tsx'

// A gas loop (sample numbers, litres and kPa, so an area is in joules). By hand: A to B at 300 kPa over 2 L is 600 J;
// B to C is an isotherm (3 x 300 = 6 x 150), 900 x ln 2 = 624 J; D to E at 50 kPa back over 5 L is -250 J; net 974 J.
const STATES: Record<string, [number, number]> = { A: [1, 300], B: [3, 300], C: [6, 150], D: [6, 50], E: [1, 50] }

export function PhaseDemo() {
  return (
    <Slide>
      <Title size="heading">One loop: the work is the area it encloses</Title>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <PhasePlot
          title="A gas loop in pressure and volume: heated at constant pressure, expanding along an isotherm, cooled, then compressed"
          states={STATES}
          processes={[
            { from: 'A', to: 'B', kind: 'isobaric', at: 'ab', shade: 'ab', label: 'expands' },
            { from: 'B', to: 'C', kind: 'isothermal', at: 'bc', shade: 'bc' },
            { from: 'C', to: 'D', kind: 'isochoric', at: 'cd', label: 'cooled' },
            { from: 'D', to: 'E', kind: 'isobaric', at: 'de', shade: 'de', label: 'squeezed' },
            { from: 'E', to: 'A', kind: 'isochoric', at: 'ea', label: 'heated' },
          ]}
          x={{ label: 'Volume', unit: 'L' }}
          y={{ label: 'Pressure', unit: 'kPa' }}
          area={{ name: 'Net work', unit: 'J' }}
          net="net"
        />
      </div>
      <Sample>invented numbers</Sample>
    </Slide>
  )
}
