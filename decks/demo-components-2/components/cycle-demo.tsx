import { Cycle, Reveal, Slide, Stat, Title } from 'slidelab'
import { Sample } from './Sample.tsx'

// A cooling loop, per kilogram of working fluid (sample numbers that balance: 60 + 200 = 260).
const WORK = 60, HEAT_IN = 200
const HEAT_OUT = WORK + HEAT_IN

export function CycleDemo() {
  return (
    <Slide gap={2}>
      <Title size="heading">One pass moves heat uphill</Title>
      <Cycle
        title="A cooling loop: compressor, condenser, valve, evaporator, with the energy on each arc"
        stages={[
          { label: 'Cold vapour', sub: 'low pressure' },
          { label: 'Hot vapour', sub: 'high pressure' },
          { label: 'Warm liquid', sub: 'high pressure' },
          { label: 'Cold mix', sub: 'low pressure' },
        ]}
        flows={[
          { label: 'Compressor', value: WORK, unit: 'kJ', kind: 'in', at: 'compress' },
          { label: 'Condenser', value: HEAT_OUT, unit: 'kJ', kind: 'out', at: 'condense' },
          { label: 'Valve', at: 'throttle' },
          { label: 'Evaporator', value: HEAT_IN, unit: 'kJ', kind: 'in', at: 'evaporate' },
        ]}
        marker={{ start: 0, compress: 1, condense: 2, throttle: 3, evaporate: 0 }}
        center={
          <Reveal at="evaporate" from={{ y: 20 }}>
            <div style={{ width: 'fit-content' }}>
              <Stat value={+(HEAT_IN / WORK).toFixed(1)} decimals={1} size={130} label="heat moved per unit of work" at="evaporate" />
            </div>
          </Reveal>
        }
      />
      <Sample>invented numbers that balance</Sample>
    </Slide>
  )
}
