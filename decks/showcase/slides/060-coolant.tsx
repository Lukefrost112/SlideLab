import { defineSlide, Slide, Reveal } from 'slidelab'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'
import { PackStage } from '../components/PackStage.tsx'
import { Swap } from '../components/Swap.tsx'
import { Sample } from '../components/Sample.tsx'

// 3D slide 4 of 4. States: flow (coolant moving through the plate's channels), warms (flow coloured by its own temperature), then the law.
export default defineSlide({
  title: SCORE.coolant.title,
  master: { section: SCORE.coolant.section, tone: SCORE.coolant.tone },
  transition: 'none',
  steps: [
    { id: 'flow', notes: 'Coolant is pumped through channels in the plate, under the cells.' },
    { id: 'warms', notes: 'It enters cool and leaves warmer, because it has picked up heat from the cells on the way. Both temperatures here are sample data.' },
    { id: 'law', notes: 'How much heat it carries off is the mass of coolant per second, times how much heat each kilogram can hold, times how much it warms. With these sample numbers, about one kilowatt.' },
  ],
  component: () => (
    <Slide tone={SCORE.coolant.tone} bleed>
      <Thermo slide="coolant" />
      <PackStage left={720} top={64} width={1136} height={620} states={{ flow: 'flow through the plate', warms: 'flow coloured by temperature, 25 to 28 °C', law: 'flow coloured by temperature' }} note="Flow path with moving dashes; colour from blue at the inlet to warmer at the outlet" />
      <div className="sc-abs" style={{ left: 232, top: 112, width: 470 }}>
        <Swap
          items={[
            { at: 'flow', node: <div><h1 className="sc-h" style={{ fontSize: 96 }}>A pump moves it.</h1><p className="sc-p" style={{ marginTop: 32 }}>Coolant runs through channels under the cells.</p></div> },
            { at: 'warms', node: <div><h1 className="sc-h" style={{ fontSize: 96 }}>It warms as it goes.</h1><p className="sc-p" style={{ marginTop: 32 }}>Cool at the inlet, warmer at the outlet.</p></div> },
            { at: 'law', node: <div><h1 className="sc-h" style={{ fontSize: 96 }}>Heat carried.</h1><p className="sc-p" style={{ marginTop: 32 }}>Coolant per second, times what a kilogram holds, times the warming.</p></div> },
          ]}
        />
      </div>
      <div className="sc-abs" style={{ left: 232, top: 724, width: 1584 }}>
        <Reveal at="law">
          <div className="sc-h sc-num" style={{ fontSize: 120, whiteSpace: 'nowrap' }}>
            <span style={{ color: 'var(--hot)' }}>Q</span> = ṁ · c · ΔT
          </div>
          <p className="sc-small" style={{ marginTop: 20, color: 'var(--color-fg)' }}>Q is heat per second, in watts. ṁ is coolant per second, in kg/s. c is what 1 kg holds per degree. ΔT is the warming.</p>
          <p className="sc-p" style={{ marginTop: 16, fontWeight: 700 }}>0.1 kg/s × 3 500 J/(kg·K) × 3 K ≈ 1 kW</p>
        </Reveal>
      </div>
      <Sample at="law">Sample numbers, rounded</Sample>
    </Slide>
  ),
})
