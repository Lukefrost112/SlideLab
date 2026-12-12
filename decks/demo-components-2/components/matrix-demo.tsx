import { Matrix, Slide, Title } from 'slidelab'
import { Sample } from './Sample.tsx'

// Three ways to cool a pack, judged on five things (sample scores; for cost and weight lower is better).
const c = (text: string, score: number) => ({ text, score })

export function MatrixDemo() {
  return (
    <Slide>
      <Title size="heading">No option wins everything, and that is the point</Title>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <Matrix
          title="Air, a cold plate and immersion compared on cooling, cost, weight, safety and service"
          options={['Air', 'Cold plate', 'Immersion']}
          criteria={[
            { label: 'Heat removed', values: [c('2 kW', 2), c('6 kW', 6), c('11 kW', 11)], at: 'heat' },
            { label: 'Cost', better: 'lower', values: [c('Low', 1), c('Medium', 2), c('High', 3)], at: 'cost' },
            { label: 'Weight', better: 'lower', values: [c('Light', 1), c('Medium', 2), c('Heavy', 3)], at: 'cost' },
            { label: 'Safety margin', values: [c('Small', 1), c('Good', 3), c('Good', 3)], at: 'safety' },
            { label: 'Service', values: [c('Easy', 3), c('Fair', 2), c('Hard', 1)], at: 'safety' },
          ]}
          tallyAt="tally"
        />
      </div>
      <Sample>invented scores</Sample>
    </Slide>
  )
}
