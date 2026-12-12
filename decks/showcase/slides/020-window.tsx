import { defineSlide, Slide, Reveal, useStepValue, useMotion } from 'slidelab'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'
import { Strip, stripX, WindowFrame } from '../components/Strip.tsx'

const X0 = 232
const W = 1584
const FROM = -20
const TO = 70
const x = (t: number) => stripX(t, X0, W, FROM, TO)
const TICKS = [-20, 0, 20, 40, 60]

export default defineSlide({
  title: SCORE.window.title,
  master: { section: SCORE.window.section, tone: SCORE.window.tone },
  transition: 'fade',
  steps: [
    { id: 'window', notes: 'A cell is happiest at room temperature, roughly twenty to forty degrees. Inside that band it lasts and it delivers full power.' },
    { id: 'cold', notes: 'Too cold, it is sluggish. Charge it hard in freezing weather and metal can plate onto the cell, which does lasting damage.' },
    { id: 'hot', notes: 'Too hot, it ages faster. Far hotter, a cell can run away: heat feeds more heat. That is why the pack needs cooling.' },
  ],
  component: () => {
    const dim = useMotion(useStepValue({ window: { c: 0, h: 0 }, cold: { c: 0, h: 1 }, hot: { c: 1, h: 0 } }, { duration: 0.8 }))
    return (
      <Slide tone={SCORE.window.tone} bleed>
        <Thermo slide="window" />
        <p className="sc-p sc-abs sc-muted" style={{ left: X0, top: 104, color: 'var(--color-muted)', fontSize: 52, fontWeight: 600, lineHeight: 1 }}>A battery likes</p>
        <h1 className="sc-h sc-abs sc-num" style={{ left: X0 - 14, top: 196, fontSize: 292, whiteSpace: 'nowrap' }}>20 to 40 °C</h1>

        <Strip x0={X0} width={W} top={540} height={96} from={FROM} to={TO}>
          <div className="sc-abs" style={{ left: 0, width: x(20) - X0, top: 0, bottom: 0, background: 'var(--color-bg)', opacity: dim.c * 0.82 }} />
          <div className="sc-abs" style={{ left: x(40) - X0, right: 0, top: 0, bottom: 0, background: 'var(--color-bg)', opacity: dim.h * 0.82 }} />
        </Strip>
        <WindowFrame left={x(20)} top={522} width={x(40) - x(20)} height={132} />
        {TICKS.map((t) => (
          <p key={t} className="sc-label sc-abs sc-num" style={{ left: x(t) - 60, width: 120, textAlign: 'center', top: 668, letterSpacing: 0, fontSize: 28, fontWeight: 700 }}>
            {t < 0 ? `−${-t}` : t}°
          </p>
        ))}
        <p className="sc-small sc-abs" style={{ left: x(20) - 30, width: x(40) - x(20) + 60, top: 722, textAlign: 'center', color: 'var(--color-fg)', fontWeight: 600 }}>Long life.<br />Full power.</p>

        <div className="sc-abs" style={{ left: X0, top: 722, width: 620 }}>
          <Reveal at="cold">
            <h2 className="sc-h" style={{ fontSize: 72, color: 'var(--cold)' }}>Too cold</h2>
            <p className="sc-p" style={{ marginTop: 16, fontSize: 40 }}>Hard charging can plate metal onto the cell. Power drops.</p>
          </Reveal>
        </div>
        <div className="sc-abs" style={{ left: x(40) + 70, top: 722, width: 1816 - x(40) - 70 }}>
          <Reveal at="hot">
            <h2 className="sc-h" style={{ fontSize: 72, color: 'var(--hot)' }}>Too hot</h2>
            <p className="sc-p" style={{ marginTop: 16, fontSize: 40 }}>Cells age faster. Far hotter, heat feeds heat.</p>
          </Reveal>
        </div>
        <p className="sc-sample">Typical range, rounded</p>
      </Slide>
    )
  },
})
