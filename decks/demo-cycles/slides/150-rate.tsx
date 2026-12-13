import { defineSlide, Model, RateCurve, Readout, Slider, Stack, useModel } from 'slidelab'
import { rate } from '../components/batteryheat.ts'
import { TitledArea } from '../components/TitledArea.tsx'

function Curve() {
  const { inputs } = useModel(rate)
  return <RateCurve eaKJ={inputs.eaKJ} tempC={inputs.tempC} />
}

export default defineSlide({
  title: 'Ageing rate',
  steps: ['room', 'hot', 'sensitive'],
  master: { section: 'Battery heat' },
  notes: 'The Arrhenius model: the rate of the ageing reaction goes as exp(minus Ea over R T). With 50 kJ per mole, ten degrees warmer is about twice as fast. A higher activation energy makes the curve steeper. This is a model of ageing by heat for one mechanism; cold damages a cell in other ways, which this curve does not show.',
  component: () => (
    <TitledArea title="Heat ages a cell faster and faster" note="A model, not a measurement. Sample cell: 10 years at 25 °C, activation energy 50 kJ/mol, last step 80" columns="minmax(0,1fr) minmax(0,1.6fr)">
      <Model of={rate} steps={{ room: { eaKJ: 50, tempC: 25 }, hot: { eaKJ: 50, tempC: 45 }, sensitive: { eaKJ: 80, tempC: 45 } }}>
        <Stack gap={4}>
          <Readout output="rate" size="large" label="Times faster than at 25 °C" decimals={1} />
          <Readout output="life" size="medium" label="Life of the sample cell" decimals={1} />
          <Slider input="tempC" ticks={false} />
        </Stack>
        <div style={{ position: 'relative', minHeight: 0 }}><Curve /></div>
      </Model>
    </TitledArea>
  ),
})
