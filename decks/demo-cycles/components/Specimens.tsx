import type { ReactNode } from 'react'
import { TitledArea } from './TitledArea.tsx'

/** Four machines in a two by two grid, each with its name under it. */
export function Specimens(props: { title: string; items: { name: string; machine: ReactNode }[]; note?: string }) {
  return (
    <TitledArea title={props.title} note={props.note}>
      <div style={{ position: 'absolute', inset: '24px 0 0', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gridTemplateRows: 'minmax(0,1fr) minmax(0,1fr)', gap: '16px 40px' }}>
        {props.items.map((it) => (
          <div key={it.name} style={{ position: 'relative' }}>
            <div style={{ position: 'absolute', inset: '0 0 44px' }}>{it.machine}</div>
            <div className="sl-kicker" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, textAlign: 'center' }}>{it.name}</div>
          </div>
        ))}
      </div>
    </TitledArea>
  )
}
