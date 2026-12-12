import { useRelayStatus } from './relay.ts'

const TEXT = { off: 'Not connected', connecting: 'Connecting...', online: 'Connected', lost: 'Reconnecting...', refused: 'Not paired' } as const

/** Whether this device can reach the laptop. When the road is lost the show goes on from the laptop; this says so. */
export function ConnectionChip() {
  const s = useRelayStatus()
  return (
    <span className="rm-chip" data-state={s} role="status">
      <i /> {TEXT[s]}
      {s === 'refused' && <> <a href="/pair">Pair again</a></>}
    </span>
  )
}
