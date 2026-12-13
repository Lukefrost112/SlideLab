import { defineSlide, HeatExchanger, Line, Model, Plot, Readout, Slider, Stack, useModel } from 'slidelab'
import { exchangerAt, heatx } from '../components/exchanger.ts'
import { TitledArea } from '../components/TitledArea.tsx'

function Picture() {
  const { inputs } = useModel(heatx)
  return <HeatExchanger exchanger={exchangerAt(inputs.UA)} title="A counterflow heat exchanger: hot water along the top, cold water the other way along the bottom, heat through the wall between them" />
}

function Profile() {
  const { outputs: o } = useModel(heatx)
  return (
    <Plot x={{ label: 'Along the exchanger', domain: [0, 1], ticks: 2, format: (v) => (v === 0 ? '' : `${Math.round(v * 100)} %`) }} y={{ label: 'Temperature  °C', domain: [0, 100], ticks: 5 }} title="Temperature of the two streams along the exchanger: the hot one cools, the cold one warms, and the gap between them narrows or widens">
      <Line data={o.hotCurve} color="series-2" label="Hot water" endDot={false} />
      <Line data={o.coldCurve} color="series-1" label="Cold water" endDot={false} />
    </Plot>
  )
}

export default defineSlide({
  title: 'Counterflow exchanger',
  steps: ['small', 'large'],
  master: { section: 'Machines' },
  notes: 'More wall area (or a better wall) moves more heat and pulls the outlet temperatures towards the other stream\'s inlet. The cold stream can leave hotter than the hot stream does: only possible when they run in opposite directions.',
  component: () => (
    <TitledArea title="Opposite directions, the best use of the wall" note="Hot water 90 °C at 2 kW/K, cold water 20 °C at 3 kW/K" columns="minmax(0,1fr) minmax(0,2fr)">
      <Model of={heatx} steps={{ small: { UA: 1500 }, large: { UA: 12000 } }}>
        <Stack gap={3}>
          <Readout output="heat" size="hero" label="Heat moved" scale={1 / 1000} unit="kW" decimals={0} />
          <Readout output="effectiveness" size="medium" label="Share of the most that is possible" decimals={0} />
          <Readout output="coldOut" size="medium" label="Cold water leaves at" decimals={0} />
          <Slider input="UA" ticks={false} />
        </Stack>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
          <div style={{ position: 'relative', flex: '1 1 0', minHeight: 0 }}><Picture /></div>
          <div style={{ position: 'relative', flex: '1 1 0', minHeight: 0 }}><Profile /></div>
        </div>
      </Model>
    </TitledArea>
  ),
})
