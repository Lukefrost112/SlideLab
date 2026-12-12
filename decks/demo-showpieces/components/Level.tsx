import { Stagger } from 'slidelab'

// One floor of the "tower": a big word, a rail on the left that shows which level this is, and one plain sentence.
// Used by the demo slides that show vertical and depth transitions.

export const LEVELS = ['Vehicle', 'Pack', 'Module', 'Cell', 'Material'] as const

const tint = [
  'color-mix(in srgb, var(--color-bg) 78%, var(--color-accent-2))',
  'color-mix(in srgb, var(--color-bg) 70%, var(--color-accent))',
  'color-mix(in srgb, var(--color-bg) 84%, var(--color-accent-2))',
  'color-mix(in srgb, var(--color-bg) 62%, var(--color-accent))',
  'color-mix(in srgb, var(--color-bg) 90%, var(--color-fg))',
]

export function Level(props: { index: number; transition: string; sentence: string; facts: string[] }) {
  const { index, transition, sentence, facts } = props
  return (
    <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(180deg, ${tint[index]}, var(--color-bg) 120%)` }}>
      <p data-lab-allow="contrast" style={{ position: 'absolute', left: 168, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)' }}>
        {`03 / ${transition.toUpperCase()}`}
      </p>
      <div aria-hidden="true" style={{ position: 'absolute', left: 96, top: 180, bottom: 120, width: 4, background: 'var(--color-line)' }}>
        {LEVELS.map((_, i) => (
          <div key={i} style={{ position: 'absolute', left: -10, top: `${(i / (LEVELS.length - 1)) * 100}%`, width: 24, height: 24, marginTop: -12, borderRadius: 12, background: i === index ? 'var(--color-accent)' : 'var(--color-bg)', border: '3px solid var(--color-fg)', opacity: i === index ? 1 : 0.55 }} />
        ))}
      </div>
      <h2 style={{ position: 'absolute', left: 168, top: 200, margin: 0, fontSize: 300, lineHeight: 1, fontWeight: 800, letterSpacing: '-0.04em', color: 'var(--color-fg)' }}>{LEVELS[index]}</h2>
      <p style={{ position: 'absolute', left: 176, top: 540, width: 1100, margin: 0, fontSize: 44, lineHeight: 1.3, color: 'var(--color-fg)' }}>{sentence}</p>
      <Stagger effect="deep" style={{ position: 'absolute', left: 176, top: 760, display: 'flex', gap: 24 }}>
        {facts.map((f) => (
          <span key={f} style={{ border: '2px solid var(--color-fg)', borderRadius: 40, padding: '14px 28px', fontFamily: 'var(--font-mono)', fontSize: 28, letterSpacing: '0.04em', color: 'var(--color-fg)' }}>{f}</span>
        ))}
      </Stagger>
    </div>
  )
}
