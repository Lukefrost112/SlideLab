import { defineSlide, Slide } from 'slidelab'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'
import { PackStage } from '../components/PackStage.tsx'
import { Swap } from '../components/Swap.tsx'
import { HeatLegend } from '../components/HeatLegend.tsx'
import { Sample } from '../components/Sample.tsx'
import { Reveal } from 'slidelab'

// 3D slide 3 of 4. States: cutaway (section through one module), then the temperature field on the cut face.
export default defineSlide({
  title: SCORE.inside.title,
  master: { section: SCORE.inside.section, tone: SCORE.inside.tone },
  transition: 'none',
  steps: [
    { id: 'cut', notes: 'Cut a module open. The cells stand in rows, with the coolant plate under them.' },
    { id: 'field', notes: 'Now colour the cut face by temperature. The cells in the middle run hottest, because they have the least surface to lose heat through. This picture is sample data.' },
  ],
  component: () => (
    <Slide tone={SCORE.inside.tone} bleed>
      <Thermo slide="inside" />
      <PackStage left={720} top={64} width={1136} height={952} states={{ cut: 'section cut through a module', field: 'section cut with temperature field' }} note="Section plane through one module; cells coloured 20 to 60 °C on the deck ramp" />
      <div className="sc-abs" style={{ left: 232, top: 112, width: 470 }}>
        <Swap
          items={[
            { at: 'cut', node: <div><h1 className="sc-h" style={{ fontSize: 96 }}>Cut it open.</h1><p className="sc-p" style={{ marginTop: 32 }}>Cells in rows, the coolant plate below them.</p></div> },
            { at: 'field', node: <div><h1 className="sc-h" style={{ fontSize: 96 }}>The middle runs hottest.</h1><p className="sc-p" style={{ marginTop: 32 }}>Cells there have the least surface to lose heat through.</p></div> },
          ]}
        />
      </div>
      <div className="sc-abs" style={{ left: 232, top: 900 }}>
        <Reveal at="field">
          <HeatLegend from={20} to={60} width={470} label="" />
        </Reveal>
      </div>
      <Sample at="field">Sample data</Sample>
    </Slide>
  ),
})
