import { Columns, Cycle, Kicker, Reveal, Slide, Stack, Stat, Title } from 'slidelab'
import { Sample } from './Sample.tsx'

// A cooling loop, per kilogram of working fluid (sample numbers that balance: 60 + 200 = 260).
const WORK = 60, HEAT_IN = 200
const HEAT_OUT = WORK + HEAT_IN

export function CycleDemo() {
  return (
    <Slide>
      <Columns cols="1:2.5" gap={4} grow align="stretch">
        <Stack gap={4} justify="between">
          <Stack gap={3}>
            <Kicker>Cooling loop</Kicker>
            <Title size="heading">One pass moves heat uphill</Title>
          </Stack>
          <Stack gap={2}>
            <Reveal at="evaporate" from={{ y: 20 }}>
              <Stat value={+(HEAT_IN / WORK).toFixed(1)} decimals={1} size={150} label="heat moved per unit of work" at="evaporate" />
            </Reveal>
            <Sample>invented numbers</Sample>
          </Stack>
        </Stack>
        <Cycle
          title="A cooling loop: compressor, condenser, valve, evaporator, with the energy on each arc"
          nodeWidth={310}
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
            <Reveal at="evaporate" from={{ y: 16 }}>
              <div className="sl-num" style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 52, lineHeight: 1.1, letterSpacing: '-0.02em' }}>
                {WORK} + {HEAT_IN} = {HEAT_OUT} kJ
                <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 400, fontSize: 'var(--text-label)', letterSpacing: 0, color: 'var(--color-muted)', marginTop: 8 }}>energy in equals energy out</div>
              </div>
            </Reveal>
          }
        />
      </Columns>
    </Slide>
  )
}
