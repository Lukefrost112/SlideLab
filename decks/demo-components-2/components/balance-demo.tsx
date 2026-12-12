import { Balance, Columns, crossings, Kicker, Reveal, Slide, Stack, Stat, Title } from 'slidelab'
import { Sample } from './Sample.tsx'

// Heat a cell makes and heat the cooling takes away, against the cell temperature (sample formulas, one point every 10 degrees):
// made = 0.4 + 0.02 e^((T - 20) / 32) kW, taken away = 0.02 (T - 20) kW.
const T = Array.from({ length: 19 }, (_, i) => 20 + i * 10)
const made = (t: number) => Math.round((0.4 + 0.02 * Math.exp((t - 20) / 32)) * 1000) / 1000
const taken = (t: number) => Math.round(0.02 * (t - 20) * 1000) / 1000
const MADE: [number, number][] = T.map((t) => [t, made(t)])
const TAKEN: [number, number][] = T.map((t) => [t, taken(t)])
const SAFE = crossings(MADE, TAKEN)[0]!.x

export function BalanceDemo() {
  return (
    <Slide>
      <Columns cols="3.3:1" gap={4} grow align="stretch">
        <Balance
          title="Heat made and heat taken away against cell temperature, crossing at a safe point and a point of no return"
          x={{ label: 'Cell temperature', unit: '°C', domain: [20, 200] }}
          y={{ label: 'Heat', unit: 'kW', domain: [0, 6] }}
          a={{ label: 'Made', points: MADE, color: 'accent', at: 'made' }}
          b={{ label: 'Taken away', points: TAKEN, color: 'accent-2', at: 'taken' }}
          shade="shade"
          winLabels={['Heat builds up', 'Cooling wins']}
          mark="mark"
          crossLabel={(c) => `${Math.round(c.x)} °C`}
        />
        <Stack gap={4} justify="between">
          <Stack gap={3}>
            <Kicker>Balance</Kicker>
            <Title size="heading">Two points where made equals taken</Title>
          </Stack>
          <Stack gap={2}>
            <Reveal at="mark" from={{ y: 20 }}>
              <Stat value={Math.round(SAFE)} unit="°C" size={150} label="the safe point" at="mark" />
            </Reveal>
            <Sample>invented formulas</Sample>
          </Stack>
        </Stack>
      </Columns>
    </Slide>
  )
}
