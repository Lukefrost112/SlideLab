import { defineSlide, Frame, Tex, Columns, Text } from 'slidelab'

export default defineSlide({
  title: 'Maths',
  steps: ['law', 'power', 'unit'],
  master: { section: 'Maths' },
  component: () => (
    <Frame title="Energy, power and time">
      <Tex
        tex={String.raw`\term{E}{E} = \term{P}{P} \cdot \term{t}{t}`}
        size="huge"
        terms={{ E: { color: 'accent', label: 'energy, in joules' }, P: { color: 'accent-2', label: 'power, in watts' }, t: { color: 'positive', label: 'time, in seconds' } }}
        focus={{ law: ['E', 'P', 't'], power: ['P'], unit: ['E'] }}
      />
      <Columns cols="3:2" gap={5}>
        <Text muted size="small">A 100 W bulb left on for one hour uses 360 000 J.</Text>
        <span />
      </Columns>
    </Frame>
  ),
})
