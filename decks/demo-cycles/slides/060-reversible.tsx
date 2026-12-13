import { defineSlide, Loop, useStep } from 'slidelab'
import { carCycle, hotDay } from '../components/heatpump.ts'
import { TitledArea } from '../components/TitledArea.tsx'

const winter = carCycle(5)
const summer = hotDay()

function Both() {
  const summerNow = useStep().id === 'cooling'
  return <Loop cycle={summerNow ? summer : winter} mode={{ heating: 'heating', cooling: 'cooling' }} points="values" marker color="temperature" />
}

export default defineSlide({
  title: 'Heating and cooling',
  steps: ['heating', 'cooling'],
  master: { section: 'Heat pump' },
  notes: 'Same machines, same fluid, other conditions: each step has its own cycle, computed. A real car swaps the roles with a four-way valve; here only the words and the heat arrows follow. Colour shows temperature on a fixed scale.',
  component: () => (
    <TitledArea title="The same machines, heat the other way" note="Winter 5 °C, 3 kW of heat; summer 35 °C, 3 kW of cooling">
      <Both />
    </TitledArea>
  ),
})
