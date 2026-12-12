import type { ReactNode } from 'react'

/** Small label that says the numbers on a demo slide are invented. */
export function Sample(props: { children?: ReactNode }) {
  return (
    <p style={{ margin: 0, fontSize: 'var(--text-label)', fontFamily: 'var(--font-label)', fontWeight: 'var(--label-weight)', textTransform: 'var(--label-case)' as never, letterSpacing: 'var(--label-tracking)', color: 'var(--color-muted)' }}>
      Sample data{props.children ? ` · ${props.children}` : ''}
    </p>
  )
}
