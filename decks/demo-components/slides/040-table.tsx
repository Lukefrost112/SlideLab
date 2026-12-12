import { defineSlide, Frame, Table } from 'slidelab'

const rows = [
  { source: 'Petrol', density: 12.8, eff: 25, note: 'Burnt in an engine' },
  { source: 'Lithium-ion cell', density: 0.25, eff: 90, note: 'Charge and discharge' },
  { source: 'Lead-acid battery', density: 0.04, eff: 80, note: 'Car starter' },
  { source: 'Hydrogen, compressed', density: 1.4, eff: 45, note: 'Tank at 700 bar, fuel cell' },
]

export default defineSlide({
  title: 'Table',
  steps: ['plain', 'density', 'efficiency'],
  master: { section: 'Storage' },
  component: () => (
    <Frame title="What a kilogram of storage gives">
      <Table
        columns={[
          { key: 'source', label: 'Store' },
          { key: 'density', label: 'Energy', unit: 'kWh/kg', decimals: 2 },
          { key: 'eff', label: 'Round trip', unit: '%' },
          { key: 'note', label: 'Typical use' },
        ]}
        rows={rows}
        highlight={[
          { at: 'density', until: 'efficiency', cols: ['density'] },
          { at: 'efficiency', cells: [[1, 'eff']] },
        ]}
        caption="Sample figures, rounded."
      />
    </Frame>
  ),
})
