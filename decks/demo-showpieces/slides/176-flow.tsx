import { defineSlide, FlowField, SplitText } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)', zIndex: 5 } as const
const cap = { position: 'absolute', left: 96, bottom: 72, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.06em', color: 'var(--color-fg)', zIndex: 5 } as const
const scrim = { position: 'absolute', left: 0, right: 0, bottom: 0, height: 220, background: 'linear-gradient(0deg, rgba(14,15,18,0.92), rgba(14,15,18,0))', zIndex: 4 } as const

export default defineSlide({
  title: 'Flow',
  steps: ['cylinder', 'channel', 'plume', 'vortices'],
  transition: 'fade',
  notes: 'Streaks follow closed-form flows. Past a cylinder, through a narrowing channel (it speeds up), warm air rising in a plume, and a vortex pair.',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <FlowField flow={{ cylinder: 'cylinder', channel: 'channel', plume: 'plume', vortices: 'vortices' }} />
      <div style={scrim} />
      <p data-lab-allow="contrast" style={label}>17 / FLOW</p>
      <SplitText as="p" at="cylinder" until="channel" by="chars" effect="fade" style={cap}>AIR FLOWS PAST A CYLINDER</SplitText>
      <SplitText as="p" at="channel" until="plume" by="chars" effect="fade" style={cap}>THE CHANNEL NARROWS, SO THE FLOW SPEEDS UP</SplitText>
      <SplitText as="p" at="plume" until="vortices" by="chars" effect="fade" style={cap}>WARM AIR RISES IN A PLUME</SplitText>
      <SplitText as="p" at="vortices" by="chars" effect="fade" style={cap}>A PAIR OF VORTICES</SplitText>
    </div>
  ),
})
