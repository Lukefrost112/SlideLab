import type { ReactNode } from 'react'

/** The usual slide: a title and a content area, inside the safe margin. */
export function Frame(props: { title: string; children: ReactNode }) {
  return (
    <section style={{ position: 'absolute', inset: 0, padding: 'var(--margin)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <h1 style={{ margin: 0, fontSize: 'var(--text-title)', lineHeight: 1.1, fontWeight: 700, letterSpacing: '-0.02em' }}>{props.title}</h1>
      <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>{props.children}</div>
    </section>
  )
}
