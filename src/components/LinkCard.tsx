import { qrPath } from './qr.ts'

/** A web address with a QR code drawn as vector shapes. The whole card is one link, also in the PDF. */
export function LinkCard(props: { title: string; href: string; description?: string; qr?: boolean; size?: 'large' | 'medium' }) {
  const showQr = props.qr ?? true
  const code = showQr ? qrPath(props.href) : null
  const shown = props.href.replace(/^https?:\/\//, '').replace(/\/$/, '')
  return (
    <a className={`sl-linkcard sl-card${props.size === 'medium' ? ' sl-linkcard-medium' : ''}`} href={props.href}>
      <div className="sl-linkcard-text">
        <div className="sl-linkcard-title">{props.title}</div>
        {props.description && <div className="sl-linkcard-desc">{props.description}</div>}
        <div className="sl-linkcard-url">{shown}</div>
      </div>
      {code && (
        <div className="sl-linkcard-qr" data-tone="light" role="img" aria-label={`QR code for ${shown}`}>
          <svg viewBox={`0 0 ${code.size} ${code.size}`} shapeRendering="crispEdges">
            <path d={code.d} fill="var(--color-fg)" />
          </svg>
        </div>
      )}
    </a>
  )
}
