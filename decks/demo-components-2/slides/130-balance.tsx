import { defineSlide } from 'slidelab'
import { BalanceDemo } from '../components/balance-demo.tsx'

export default defineSlide({
  title: 'Balance',
  steps: ['made', 'taken', 'shade', 'mark'],
  master: { section: 'Charts' },
  component: BalanceDemo,
})
