import { defineSlide, Panel, Slide, Stat, Subtitle, Title } from 'slidelab'

export default defineSlide({
  title: 'Title',
  master: false,
  notes: 'Welcome everyone. Say what the talk is about in one sentence, then move on. Aim for 30 seconds.',
  component: () => (
    <Slide bleed>
      <div style={{ position: 'absolute', left: 96, bottom: 110, width: 1200, display: 'grid', gap: 40 }}>
        <Title size="display">Pointing at things</Title>
        <Subtitle>A sample deck for trying comments, pointers and the presenter window.</Subtitle>
      </div>
      <Panel tone="accent" radius={false} pad={0} style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 600, padding: '72px 72px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
        <Stat value={12} unit="tools" label="in the presenter's hands" size={210} />
      </Panel>
    </Slide>
  ),
})
