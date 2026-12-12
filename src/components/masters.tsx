import type { ComponentType } from 'react'
import type { MasterProps, ThemeName } from '../core/types.ts'

// A master is drawn around every slide: header, footer, page number, progress. It sits outside the part of the
// stage that is rebuilt for each slide, so it stays where it is when slides change. It cannot see steps.

const two = (n: number) => String(n).padStart(2, '0')

/** Signal: a ruled header strip and a red progress edge. */
export function SignalMaster(p: MasterProps) {
  return (
    <>
      <header className="sl-m-signal-head">
        <span>{p.section ?? p.deckTitle}</span>
        <span className="sl-num">
          {two(p.number)} / {two(p.total)}
        </span>
      </header>
      <div className="sl-m-signal-progress" style={{ width: `${(p.number / p.total) * 100}%` }} />
    </>
  )
}

/** Instrument: crop marks, a status line at the bottom with a tick scale as the progress. */
export function InstrumentMaster(p: MasterProps) {
  const ticks = Math.min(p.total, 40)
  const at = Math.round((p.number / p.total) * ticks)
  return (
    <>
      <i className="sl-m-crop sl-m-crop-tl" />
      <i className="sl-m-crop sl-m-crop-tr" />
      <i className="sl-m-crop sl-m-crop-bl" />
      <i className="sl-m-crop sl-m-crop-br" />
      <header className="sl-m-instr-head">
        <span>{p.deckTitle}</span>
        <span>{p.section ?? ''}</span>
      </header>
      <footer className="sl-m-instr-foot">
        <span className="sl-num">
          {two(p.number)}/{two(p.total)}
        </span>
        <span className="sl-m-ticks">
          {Array.from({ length: ticks }, (_, i) => (
            <i key={i} className={i < at ? 'on' : i === at ? 'now' : ''} />
          ))}
        </span>
      </footer>
    </>
  )
}

/** Poster: no header; a round page number and a thick progress bar at the bottom. */
export function PosterMaster(p: MasterProps) {
  return (
    <>
      <div className="sl-m-poster-track">
        <i style={{ width: `${(p.number / p.total) * 100}%` }} />
      </div>
      <footer className="sl-m-poster-foot">
        <span>{p.section ?? p.deckTitle}</span>
        <span className="sl-m-poster-num sl-num">{p.number}</span>
      </footer>
    </>
  )
}

export const THEME_MASTERS: Record<ThemeName, ComponentType<MasterProps>> = {
  signal: SignalMaster,
  instrument: InstrumentMaster,
  poster: PosterMaster,
}
