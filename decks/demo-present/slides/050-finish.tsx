import { defineSlide, Frame, List } from 'slidelab'

export default defineSlide({
  title: 'To remember',
  notes: 'Read the three lines slowly. Then stop talking.',
  master: { section: 'End' },
  component: () => (
    <Frame title="To remember">
      <List items={['Press c to comment on what you see.', 'Press p for the presenter window.', 'Press ? for every shortcut.']} />
    </Frame>
  ),
})
