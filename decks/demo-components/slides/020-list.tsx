import { defineSlide, Frame, List, Subtitle } from 'slidelab'

export default defineSlide({
  title: 'Text and list',
  steps: ['intro', 'chem', 'heat', 'wind'],
  master: { section: 'Sources' },
  component: () => (
    <Frame title="Where the energy comes from" kicker="Part one">
      <Subtitle>Every kilowatt-hour starts as one of a few things.</Subtitle>
      <List
        size="large"
        steps={['intro', 'chem', 'heat', 'wind']}
        items={[
          { text: 'Sunlight, arriving at about 1.36 kW per square metre above the air', note: 'Solar constant, top of the atmosphere' },
          { text: 'Chemical bonds in fuel and food' },
          { text: 'Heat from radioactive decay inside the Earth' },
          { text: 'Gravity, through tides and falling water' },
        ]}
      />
    </Frame>
  ),
})
