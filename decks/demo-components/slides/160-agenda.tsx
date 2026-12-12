import { Agenda, defineSlide, Frame } from 'slidelab'

export default defineSlide({
  title: 'Agenda',
  master: { section: 'Overview' },
  component: () => (
    <Frame title="Today">
      <Agenda
        items={[
          { title: 'Where energy comes from', note: '5 min' },
          { title: 'How it is stored', note: '10 min' },
          { title: 'What it costs', note: '5 min' },
          { title: 'Questions', note: '5 min' },
        ]}
        current={1}
      />
    </Frame>
  ),
})
