import { Battery, Cpu, Sun, Zap } from 'lucide-react'
import { defineSlide, Diagram, Frame } from 'slidelab'

export default defineSlide({
  title: 'Diagram',
  steps: ['source', 'store', 'use', 'return'],
  master: { section: 'Diagrams' },
  component: () => (
    <Frame title="Power takes a path through the pack">
      <Diagram
        nodes={[
          { id: 'sun', label: 'Solar panel', sub: 'Makes DC', col: 0, row: 0, icon: Sun, at: 'source' },
          { id: 'ctl', label: 'Charge controller', sub: 'Limits current', col: 1, row: 0, icon: Zap, at: 'source' },
          { id: 'bat', label: 'Battery pack', sub: '48 cells in series', col: 2, row: 0, icon: Battery, tone: 'accent', at: 'store' },
          { id: 'load', label: 'Load', sub: 'Motor and lights', col: 3, row: 0, icon: Cpu, at: 'use' },
          { id: 'bms', label: 'Battery manager', sub: 'Watches every cell', col: 2, row: 1, at: 'return' },
          { id: 'grid', label: 'Mains', sub: 'Backup charger', col: 0, row: 1, tone: 'muted', at: 'return' },
        ]}
        edges={[
          { from: 'sun', to: 'ctl', at: 'source' },
          { from: 'ctl', to: 'bat', label: '14 A', at: 'store' },
          { from: 'bat', to: 'load', label: '20 A', at: 'use' },
          { from: 'bms', to: 'bat', label: 'Balance', dashed: true, at: 'return' },
          { from: 'grid', to: 'ctl', dashed: true, at: 'return' },
          { from: 'load', to: 'bms', label: 'Current sense', dashed: true, at: 'return' },
        ]}
      />
    </Frame>
  ),
})
