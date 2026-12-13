import { Boiler, defineSlide, HeatExchanger, Pump, Turbine } from 'slidelab'
import { Specimens } from '../components/Specimens.tsx'

export default defineSlide({
  title: 'Power machines',
  steps: ['signs', 'inside'],
  master: { section: 'Machines' },
  notes: 'The machines of a steam power plant and of every heat exchange: pump, boiler, turbine, exchanger.',
  component: () => {
    const look = { signs: 'symbol', inside: 'cutaway' } as const
    return (
      <Specimens
        title="Steam in, work out"
        items={[
          { name: 'Pump', machine: <Pump look={look} /> },
          { name: 'Boiler', machine: <Boiler look={look} /> },
          { name: 'Turbine', machine: <Turbine look={look} /> },
          { name: 'Heat exchanger', machine: <HeatExchanger look={look} /> },
        ]}
      />
    )
  },
})
