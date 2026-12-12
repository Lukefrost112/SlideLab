import { Closing, defineSlide, Text } from 'slidelab'

export default defineSlide({
  title: 'Closing',
  master: false,
  component: () => (
    <Closing title="Questions?">
      <Text size="large" muted>Sample deck, sample numbers. example.org/energy-demo</Text>
    </Closing>
  ),
})
