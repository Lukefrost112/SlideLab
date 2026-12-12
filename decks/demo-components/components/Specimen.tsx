import { Columns, Frame, Line, List, Plot, Stack, Stat, Table, ThemeScope } from 'slidelab'
import type { ThemeName } from 'slidelab'

// The same content in each theme, so the three can be compared side by side. Sample data, invented.
// Cool is always the blue series and Warm the red-orange one: in signal the first series is red, so the colours are named.
const curve = (k: number) => Array.from({ length: 9 }, (_, i) => [i, Math.round(100 * Math.exp(-k * i))] as [number, number])

export function Specimen(props: { theme: ThemeName; number: number }) {
  return (
    <ThemeScope theme={props.theme} master={{ title: 'Specimen', number: props.number, total: 24, section: 'Theme: ' + props.theme }}>
      <Frame title="A cell loses capacity as it is cycled" kicker="Specimen">
        <Columns cols="1:1.5" gap={5} grow align="stretch">
          <Stack gap={4}>
            <Stat value={80} unit="% left" label="after 800 full cycles" size={140} note="Sample data. Heat speeds the ageing up." />
          </Stack>
          <Plot x={{ label: 'Cycles', unit: 'hundreds', domain: [0, 8], ticks: 4 }} y={{ domain: [0, 100], ticks: 4 }} title="Sample capacity curves">
            <Line data={curve(0.04)} label="Cool" color={props.theme === 'signal' ? 'series-2' : 'series-1'} />
            <Line data={curve(0.09)} label="Warm" color={props.theme === 'signal' ? 'series-1' : 'series-2'} />
          </Plot>
        </Columns>
      </Frame>
    </ThemeScope>
  )
}

export function SpecimenText(props: { theme: ThemeName; number: number }) {
  return (
    <ThemeScope theme={props.theme} master={{ title: 'Specimen', number: props.number, total: 24, section: 'Theme: ' + props.theme }}>
      <Frame title="Three things to check before a long trip">
        <Columns cols="1.2:1" gap={5} grow>
          <List size="large" items={['Charge to about eighty percent', 'Look at the tyre pressure', 'Pack the cable']} />
          <Table
            size="small"
            columns={[{ key: 'item', label: 'Item' }, { key: 'min', label: 'Minutes', align: 'right' }]}
            rows={[{ item: 'Charge', min: 45 }, { item: 'Tyres', min: 5 }, { item: 'Cable', min: 2 }]}
            highlight={[{ at: 'main', cells: [[0, 'min']] }]}
          />
        </Columns>
      </Frame>
    </ThemeScope>
  )
}
