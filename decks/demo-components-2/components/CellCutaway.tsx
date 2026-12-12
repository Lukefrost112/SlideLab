// A side cut through a cylindrical cell, drawn with theme colours (sample illustration, schematic). Viewbox 400 x 500.
export function CellCutaway(props: { aged?: boolean }) {
  const stripes = Array.from({ length: 9 }, (_, i) => i)
  return (
    <svg viewBox="0 0 400 500" role="img" aria-label="Side cut through a cylindrical cell" style={{ display: 'block' }}>
      <rect x={170} y={14} width={60} height={34} rx={4} fill="var(--color-fg)" />
      <rect x={96} y={46} width={208} height={444} rx={22} fill="var(--color-surface)" stroke="var(--color-fg)" strokeWidth={5} />
      <rect x={112} y={60} width={176} height={30} fill="var(--color-accent-2)" opacity={0.85} />
      <rect x={112} y={102} width={176} height={372} fill="var(--color-bg)" />
      {stripes.map((i) => (
        <rect key={i} x={116 + i * 18.5} y={106} width={14} height={364} fill={i % 2 ? 'var(--series-2)' : 'var(--series-1)'} opacity={props.aged ? 0.45 : 1} />
      ))}
      <rect x={193} y={90} width={14} height={380} fill="var(--color-fg)" />
      <path d="M200 48 L200 90" stroke="var(--color-fg)" strokeWidth={5} />
    </svg>
  )
}
