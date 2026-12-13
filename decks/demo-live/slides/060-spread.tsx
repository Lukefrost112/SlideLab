import { CellSpread, defineSlide, Model, Readout, Slider, SpreadCurve, SpreadLegend, useModel } from 'slidelab'
import { Area } from '../components/Area.tsx'
import { runFor, spread } from '../components/spread.ts'

// Time moves between steps by itself (the model's duration), so the heat is seen travelling from cell to cell.
function Pack() {
  const { inputs } = useModel(spread)
  return <CellSpread run={runFor(inputs.barrier)} time={inputs.time * 60} />
}
function Legend() {
  const { inputs } = useModel(spread)
  return <SpreadLegend run={runFor(inputs.barrier)} />
}
function Count() {
  const { inputs } = useModel(spread)
  return <SpreadCurve run={runFor(inputs.barrier)} time={inputs.time * 60} />
}

export default defineSlide({
  title: 'One cell can take the whole pack with it',
  steps: ['start', 'spreading', 'everywhere', 'barrier'],
  master: { section: 'Live models' },
  notes: 'One cell fails, calculated: each cell is one temperature, heat flows to its touching neighbours and to the cooling plate, and a cell that reaches the trigger temperature releases its energy once. Start: one cell in runaway, the rest at coolant temperature. Spreading: the heat travels outward, a cell at a time. Everywhere: with no barrier the whole pack goes. Barrier: the same pack at the same minute with a layer between the cells that stops nine tenths of the heat flow: only the first cell goes. Drag the barrier slider to find how good it has to be. Where it starts matters: with these values a fire that starts at an edge or a corner crosses the pack, but one that starts in the middle stops at one cell, because six neighbours share its heat. Sample data and a simplified model, not measured on any product; part of the heat of a real cell leaves with the vented gas, which the model counts as a fixed share lost.',
  component: () => (
    <Area title="One cell can take the whole pack with it" note="Simple model, 40 round cells of 50 g, starting at the edge.">
      <Model of={spread} duration={4} steps={{
        start: { time: 0, barrier: 0 },
        spreading: { time: 2.5 },
        everywhere: { time: 5 },
        barrier: { barrier: 90 },
      }}>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: 'minmax(0,1.85fr) minmax(0,1fr)', gridTemplateRows: 'minmax(0,1fr) auto', gap: '16px 56px', paddingLeft: 48 }}>
          <div style={{ minHeight: 0, position: 'relative' }}><Pack /></div>
          <div style={{ minHeight: 0, display: 'grid', gridTemplateRows: 'auto 196px minmax(0,1fr)', gap: 6 }}>
            <div style={{ display: 'flex', gap: 56 }}>
              <Readout output="count" size="medium" label="Cells in runaway" decimals={0} />
              <Readout output="hottest" size="medium" label="Hottest cell" decimals={0} />
            </div>
            <div style={{ position: 'relative', minHeight: 0 }}><Legend /></div>
            <div style={{ position: 'relative', minHeight: 0 }}><Count /></div>
          </div>
          <Slider input="time" ticks={false} />
          <Slider input="barrier" ticks={false} />
        </div>
      </Model>
    </Area>
  ),
})
