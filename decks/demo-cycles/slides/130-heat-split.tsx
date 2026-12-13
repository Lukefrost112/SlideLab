import { defineSlide, HeatSplit, Model, Readout, Slider, Stack, useModel } from 'slidelab'
import { heatsplit } from '../components/batteryheat.ts'
import { TitledArea } from '../components/TitledArea.tsx'

function Chart() {
  const { inputs } = useModel(heatsplit)
  return <HeatSplit direction={inputs.dir > 0 ? 'discharge' : 'charge'} cRate={inputs.cRate} />
}

export default defineSlide({
  title: 'Heat in a cell',
  steps: ['discharge', 'charge'],
  master: { section: 'Battery heat' },
  notes: 'Heat made in a cell has two parts. The resistance part, current squared times resistance, is always heat and grows with the square of the speed. The reaction part is the entropy term, minus current times temperature times dU/dT: it grows only with the current, and it changes sign when the current changes direction. With this sample cell it makes heat on discharge and takes heat in on charge. Below about half a C it is the larger part; above that the resistance part wins. Heat made is above the axis, heat taken in is below it; discharge current is positive.',
  component: () => (
    <TitledArea title="Fast charging heats by resistance" note="Sample cell 60 Ah, 1 mΩ, dU/dT −0.1 mV/K. Heat made is above the line, heat taken in below it" columns="minmax(0,1fr) minmax(0,1.6fr)">
      <Model of={heatsplit} steps={{ discharge: { dir: 1 }, charge: { dir: -1 } }}>
        <Stack gap={4}>
          <Readout output="total" size="large" label="Heat made in the cell" decimals={1} />
          <Readout output="resistive" size="medium" label="Resistance part, always heat" decimals={1} />
          <Readout output="reaction" size="medium" label="Reaction part, sign follows the current" decimals={1} />
          <Slider input="cRate" ticks={false} />
        </Stack>
        <div style={{ position: 'relative', minHeight: 0 }}><Chart /></div>
      </Model>
    </TitledArea>
  ),
})
