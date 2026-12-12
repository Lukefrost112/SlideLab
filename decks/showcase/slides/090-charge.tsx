import { defineSlide, Slide, Sankey, HeatHaze } from 'slidelab'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'
import { tempColor } from '../components/ramp.ts'
import { Sample } from '../components/Sample.tsx'

// Where the heat of a fast charge goes. Sample data, in percent of the heat made.
export default defineSlide({
  title: SCORE.charge.title,
  master: { section: SCORE.charge.section, tone: SCORE.charge.tone },
  transition: 'fade',
  steps: [
    { id: 'sources', notes: 'During a fast charge, heat is made in three places: mostly inside the cells, then in the joints and strips between them, then in the electronics. Together that is the heat to get rid of.' },
    { id: 'sinks', notes: 'Most of it is carried off by the coolant. A little warms the pack itself, and a little escapes to the air around it. These numbers are sample data.' },
  ],
  component: () => (
    <Slide tone={SCORE.charge.tone} bleed>
      <HeatHaze color={tempColor(72)} intensity={0.26} from="bottom" />
      <Thermo slide="charge" />
      <h1 className="sc-h sc-abs" style={{ left: 232, top: 100, fontSize: 118, width: 1500 }}>Most of the heat leaves with the coolant.</h1>
      <div className="sc-abs sc-sankey" style={{ left: 232, top: 340, width: 1584, height: 604 }}>
        <Sankey
          unit="%"
          labels="outer"
          title="Heat of a fast charge: made in the cells, joints and electronics, then carried away by the coolant, warming the pack, or lost to the air."
          nodes={[
            { id: 'cells', label: 'Inside the cells', color: tempColor(70) },
            { id: 'joints', label: 'Joints and strips', color: tempColor(55) },
            { id: 'elec', label: 'Electronics', color: tempColor(43) },
            { id: 'heat', label: 'Heat made', color: tempColor(62) },
            { id: 'coolant', label: 'Coolant carries off', color: tempColor(6) },
            { id: 'pack', label: 'Warms the pack', color: tempColor(44) },
            { id: 'air', label: 'Lost to the air', color: tempColor(14) },
          ]}
          links={[
            { from: 'cells', to: 'heat', value: 70, at: 'sources' },
            { from: 'joints', to: 'heat', value: 20, at: 'sources' },
            { from: 'elec', to: 'heat', value: 10, at: 'sources' },
            { from: 'heat', to: 'coolant', value: 78, at: 'sinks' },
            { from: 'heat', to: 'pack', value: 14, at: 'sinks' },
            { from: 'heat', to: 'air', value: 8, at: 'sinks' },
          ]}
        />
      </div>
      <Sample style={{ color: 'var(--color-fg)' }}>Sample data, percent of the heat</Sample>
    </Slide>
  ),
})
