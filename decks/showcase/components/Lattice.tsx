import { random } from 'slidelab'

// Matter as dots: `loose` is 0 for a tidy lattice (a solid) up to 1 for dots that have let go of their places (a liquid).
// Offsets come from a seeded sequence, so the same step always gives the same picture.
export function Lattice(props: { cols: number; rows: number; gap: number; radius: number; loose: number; colour: string }) {
  const rnd = random('lattice')
  const dots = []
  for (let r = 0; r < props.rows; r++) {
    for (let c = 0; c < props.cols; c++) {
      const a = rnd() * Math.PI * 2
      const d = 0.2 + rnd() * 0.45
      const spin = rnd() // some dots let go sooner than others
      const k = Math.min(1, Math.max(0, props.loose * 1.5 - spin * 0.5))
      const x = (c + 0.5) * props.gap + Math.cos(a) * d * props.gap * k * 0.85
      const y = (r + 0.5) * props.gap + Math.sin(a) * d * props.gap * k * 0.85
      dots.push(<circle key={`${r}-${c}`} cx={x.toFixed(1)} cy={y.toFixed(1)} r={props.radius} fill={props.colour} />)
    }
  }
  return (
    <svg width={props.cols * props.gap} height={props.rows * props.gap} viewBox={`0 0 ${props.cols * props.gap} ${props.rows * props.gap}`} role="img" aria-label={props.loose > 0.5 ? 'Loose particles of a liquid' : 'Particles in a tidy lattice'}>
      {dots}
    </svg>
  )
}
