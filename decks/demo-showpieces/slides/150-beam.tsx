import { defineSlide, Beam, SplitText } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)' } as const
const cap = { position: 'absolute', left: 96, bottom: 72, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.06em', color: 'var(--color-fg)' } as const

// nodes: centre x, y
const NODES = [
  { id: 'grid', t: 'Grid', x: 260, y: 540 },
  { id: 'charger', t: 'Charger', x: 700, y: 540 },
  { id: 'pack', t: 'Pack', x: 1140, y: 540 },
  { id: 'motor', t: 'Motor', x: 1620, y: 330 },
  { id: 'heat', t: 'Heat', x: 1620, y: 750 },
]
const W = 300, H = 150

// the lines the energy runs along (slide px)
const IN = ['M410 540 C520 540 550 540 550 540', 'M850 540 L990 540']
const OUT = ['M1290 540 C1400 540 1400 330 1470 330', 'M1290 540 C1400 540 1400 750 1470 750']

export default defineSlide({
  title: 'Where the energy goes',
  steps: ['still', 'charge', 'drive', 'hot'],
  transition: 'fade',
  notes: 'Light pulses run along the lines of a diagram. Charging fills the pack; driving empties it to the motor; and when it is hot, more of it goes to heat.',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <svg viewBox="0 0 1920 1080" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden="true">
        {[...IN, ...OUT].map((d, i) => (
          <path key={i} d={d} fill="none" stroke="color-mix(in srgb, var(--color-fg) 35%, transparent)" strokeWidth="3" />
        ))}
      </svg>
      {NODES.map((n) => (
        <div
          key={n.id}
          style={{ position: 'absolute', left: n.x - W / 2, top: n.y - H / 2, width: W, height: H, borderRadius: 28, border: '3px solid var(--color-fg)', display: 'grid', placeItems: 'center', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 60, color: 'var(--color-fg)', background: 'color-mix(in srgb, var(--color-bg) 85%, var(--color-fg))' }}
        >
          {n.t}
        </div>
      ))}
      <Beam paths={IN} line={false} flow={{ still: { amount: 0 }, charge: { amount: 3, speed: 0.5 }, drive: { amount: 0 }, hot: { amount: 0 } }} color="var(--color-accent-2)" length={110} width={8} />
      <Beam paths={[OUT[0]!]} line={false} flow={{ still: { amount: 0 }, charge: { amount: 0 }, drive: { amount: 4, speed: 0.55 }, hot: { amount: 2, speed: 0.4 } }} length={110} width={8} />
      <Beam paths={[OUT[1]!]} line={false} flow={{ still: { amount: 0 }, charge: { amount: 0 }, drive: { amount: 1, speed: 0.3 }, hot: { amount: 5, speed: 0.7 } }} color="var(--color-accent)" length={110} width={8} />
      <p data-lab-allow="contrast" style={label}>11 / BEAM</p>
      <SplitText as="p" at="charge" until="drive" by="chars" effect="fade" style={cap}>CHARGING: ENERGY FLOWS INTO THE PACK</SplitText>
      <SplitText as="p" at="drive" until="hot" by="chars" effect="fade" style={cap}>DRIVING: MOST OF IT GOES TO THE MOTOR</SplitText>
      <SplitText as="p" at="hot" by="chars" effect="fade" style={cap}>WHEN IT IS HOT, MORE GOES TO HEAT</SplitText>
    </div>
  ),
})
