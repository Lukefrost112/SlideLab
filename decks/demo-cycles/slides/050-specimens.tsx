import { Compressor, Condenser, defineSlide, Evaporator, ExpansionValve } from 'slidelab'
import { TitledArea } from '../components/TitledArea.tsx'

const names = ['Compressor', 'Condenser', 'Expansion valve', 'Evaporator']

export default defineSlide({
  title: 'Two looks',
  steps: ['signs', 'inside'],
  master: { section: 'Machines' },
  notes: 'Each machine has a sign for diagrams and a cutaway for explaining. Sample fluid conditions.',
  component: () => {
    const look = { signs: 'symbol', inside: 'cutaway' } as const
    return (
      <TitledArea title="Each machine, from its sign to what is inside">
        <div style={{ position: 'absolute', inset: '24px 0 0', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gridTemplateRows: 'minmax(0,1fr) minmax(0,1fr)', gap: '16px 40px' }}>
          {[<Compressor key="c" look={look} />, <Condenser key="d" look={look} />, <ExpansionValve key="v" look={look} />, <Evaporator key="e" look={look} />].map((m, i) => (
            <div key={names[i]} style={{ position: 'relative' }}>
              <div style={{ position: 'absolute', inset: '0 0 44px' }}>{m}</div>
              <div className="sl-kicker" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, textAlign: 'center' }}>{names[i]}</div>
            </div>
          ))}
        </div>
      </TitledArea>
    )
  },
})
