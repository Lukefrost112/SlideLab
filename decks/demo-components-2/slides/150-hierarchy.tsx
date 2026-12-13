import { defineSlide } from 'slidelab'
import { HierarchyDemo } from '../components/hierarchy-demo.tsx'

export default defineSlide({
  title: 'Hierarchy',
  steps: ['cell', 'module', 'pack'],
  master: { section: 'Work' },
  component: HierarchyDemo,
})
