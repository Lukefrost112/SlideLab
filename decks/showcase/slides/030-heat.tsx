import { defineSlide, Slide, Reveal, useStep } from 'slidelab'
import type { CSSProperties } from 'react'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'
import { tempColor } from '../components/ramp.ts'
import { Swap } from '../components/Swap.tsx'
import { Sample } from '../components/Sample.tsx'

// Q = I squared times R, set in the deck's own sans so the page keeps one family.
const DIM = 'color-mix(in srgb, var(--color-fg) 66%, var(--color-bg))'

function Term(props: { lit: boolean; color?: string; word: string; unit: string; children: React.ReactNode; style?: CSSProperties }) {
  return (
    <span className="sc-term" style={{ color: props.lit ? (props.color ?? 'var(--color-fg)') : DIM, ...props.style }}>
      {props.children}
      <span className="sc-cap" style={{ color: props.color ?? 'var(--color-fg)', opacity: props.lit ? 1 : 0, transition: 'opacity 0.4s var(--ease)' }}>
        {props.word}
        <small>{props.unit}</small>
      </span>
    </span>
  )
}

function Formula() {
  const step = useStep()
  const all = step.is('law') || step.is('double')
  return (
    <div className="sc-h sc-abs sc-num" style={{ left: 232, top: 130, fontSize: 300, display: 'flex', gap: '0.2em', alignItems: 'baseline', whiteSpace: 'nowrap' }}>
      <Term lit={all} color="var(--hot)" word="heat" unit="per second, in watts">Q</Term>
      <span style={{ color: DIM }}>=</span>
      <Term lit={all || step.is('current')} word="current" unit="in amps">I<sup>2</sup></Term>
      <Term lit={all || step.is('resistance')} word="resistance" unit="in ohms">R</Term>
    </div>
  )
}

function Block(props: { n: number; size: number; colour: string }) {
  const g = 8
  const side = props.n === 1 ? 1 : 2
  const cell = (props.size - g * (side - 1)) / side
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${side}, ${cell}px)`, gap: g }}>
      {Array.from({ length: props.n }, (_, i) => <i key={i} style={{ width: cell, height: cell, background: props.colour, display: 'block' }} />)}
    </div>
  )
}

export default defineSlide({
  title: SCORE.heat.title,
  master: { section: SCORE.heat.section, tone: SCORE.heat.tone },
  transition: 'fade',
  steps: [
    { id: 'law', notes: 'Wherever current flows through something that resists it, heat is made. The law is one line: heat equals current squared, times resistance.' },
    { id: 'current', notes: 'Current is how much charge moves each second. It is the term that matters most, because it is squared.' },
    { id: 'resistance', notes: 'Resistance is everything in the way: the cell itself, the joints between cells and the metal strips that carry the current.' },
    { id: 'double', notes: 'Double the current and the heat does not double, it quadruples. That is why fast charging and hard driving are when the pack gets hot.' },
  ],
  component: () => (
    <Slide tone={SCORE.heat.tone} bleed>
      <Thermo slide="heat" />
      <Formula />
      <div className="sc-abs" style={{ left: 232, top: 700, width: 1040 }}>
        <Swap
          items={[
            { at: 'law', node: <p className="sc-p" style={{ fontSize: 56, fontWeight: 600 }}>Every cell, joint and wire resists the current. The resisting makes heat.</p> },
            { at: 'current', node: <p className="sc-p" style={{ fontSize: 56, fontWeight: 600 }}>Current is the charge that moves each second. It is squared, so a small rise matters.</p> },
            { at: 'resistance', node: <p className="sc-p" style={{ fontSize: 56, fontWeight: 600 }}>Resistance is everything in the way: the cell, its joints, the metal strips.</p> },
            { at: 'double', node: <h2 className="sc-h" style={{ fontSize: 100 }}>Double the current.<br /><span style={{ color: 'var(--hot)' }}>Four times</span> the heat.</h2> },
          ]}
        />
      </div>
      <div className="sc-abs" style={{ left: 1368, top: 120, width: 448 }}>
        <div style={{ display: 'grid', gap: 28, justifyItems: 'start' }}>
          <p className="sc-p" style={{ fontWeight: 800 }}>1× current</p>
          <Block n={1} size={190} colour={tempColor(42)} />
          <Reveal at="double" from={{ y: 30 }}>
            <p className="sc-p" style={{ fontWeight: 800, margin: '24px 0 28px' }}>2× current</p>
            <Block n={4} size={380} colour={tempColor(60)} />
          </Reveal>
        </div>
      </div>
      <Sample at="double">Sample temperatures</Sample>
    </Slide>
  ),
})
