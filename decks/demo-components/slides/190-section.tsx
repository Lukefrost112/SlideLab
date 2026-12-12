import { defineSlide, SectionBreak } from 'slidelab'

export default defineSlide({
  title: 'Section break',
  master: false,
  component: () => <SectionBreak number={2} title="Storing it" subtitle="What a kilogram of each store can give back." />,
})
