import { Hierarchy, Slide } from 'slidelab'
import { Sample } from './Sample.tsx'

export function HierarchyDemo() {
  return (
    <Slide>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <Hierarchy
          title="One cell, 24 cells in a module, 12 modules in a pack"
          levels={[{ name: 'Cell' }, { name: 'Module', count: 24 }, { name: 'Pack', count: 12 }]}
          focus={{ cell: 'Cell', module: 'Module', pack: 'Pack' }}
        />
      </div>
      <Sample>invented sizes</Sample>
    </Slide>
  )
}
