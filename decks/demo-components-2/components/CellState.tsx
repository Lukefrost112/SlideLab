// A small picture of a cell in one condition, for the picture slot of a range (sample art, drawn from theme colours).
export type Condition = 'cold' | 'ideal' | 'hot' | 'danger' | 'runaway' | 'vent' | 'spread'

export function CellState(props: { kind: Condition }) {
  const k = props.kind
  return (
    <svg viewBox="0 0 220 240" style={{ height: '100%', maxWidth: '100%' }} aria-hidden>
      <rect x="70" y="52" width="80" height="170" rx="16" fill="var(--color-bg)" stroke="var(--color-fg)" strokeWidth="7" />
      <rect x="94" y="32" width="32" height="22" fill="var(--color-fg)" />
      {k === 'cold' && <g stroke="var(--color-fg)" strokeWidth="7" strokeLinecap="round">{[0, 60, 120].map((a) => <line key={a} x1="110" y1="103" x2="110" y2="171" transform={`rotate(${a} 110 137)`} />)}</g>}
      {k === 'ideal' && <path d="M90 140l16 18 30-38" fill="none" stroke="var(--color-fg)" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />}
      {k === 'hot' && <g fill="none" stroke="var(--color-fg)" strokeWidth="6" strokeLinecap="round">{[88, 110, 132].map((x) => <path key={x} d={`M${x} 190c-8-14 8-24 0-38s8-24 0-38`} />)}</g>}
      {k === 'vent' && <g fill="none" stroke="var(--color-fg)" strokeWidth="6" strokeLinecap="round"><circle cx="110" cy="14" r="9" /><circle cx="88" cy="24" r="6" /><circle cx="134" cy="22" r="7" /><path d="M96 120h28M96 150h28" /></g>}
      {k === 'spread' && <g fill="var(--color-fg)"><rect x="14" y="110" width="40" height="112" rx="10" /><rect x="166" y="110" width="40" height="112" rx="10" /><path d="M118 80l-34 66h26l-10 62 44-82h-28z" stroke="var(--color-fg)" strokeWidth="4" strokeLinejoin="round" /></g>}
      {k === 'danger' && <g fill="var(--color-fg)"><rect x="102" y="96" width="16" height="62" rx="7" /><circle cx="110" cy="186" r="10" /></g>}
      {k === 'runaway' && <path d="M118 80l-34 66h26l-10 62 44-82h-28z" fill="var(--color-fg)" stroke="var(--color-fg)" strokeWidth="4" strokeLinejoin="round" />}
    </svg>
  )
}
