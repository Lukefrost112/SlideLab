import { defineSlide, Panel, Slide, Title, Subtitle, Kicker, Stat } from 'slidelab'

export default defineSlide({
  title: 'Title',
  master: false,
  component: () => (
    <Slide bleed>
      <div style={{ position: 'absolute', left: 96, top: 72, right: 700, borderBottom: 'var(--rule) solid var(--color-line)', paddingBottom: 18, display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-label)', fontSize: 'var(--text-label)', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
        <span>Sample deck</span>
        <span>Components</span>
      </div>
      <div style={{ position: 'absolute', left: 96, bottom: 110, width: 1200, display: 'grid', gap: 40 }}>
        <Title size="display">Energy in numbers</Title>
        <Subtitle>Sample figures every physics student has met, set in the Signal theme.</Subtitle>
      </div>
      <Panel tone="accent" radius={false} pad={0} style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 600, padding: '72px 72px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
        <Stat value={3.6} unit="MJ" decimals={1} label="in one kilowatt-hour" size={210} />
      </Panel>
    </Slide>
  ),
})
