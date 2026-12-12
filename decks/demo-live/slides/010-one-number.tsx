import { Columns, defineSlide, Frame, Model, Readout, Slider, Stack, Tex } from 'slidelab'
import { heating } from '../components/pack.ts'
import { SampleNote } from '../components/Sample.tsx'

export default defineSlide({
  title: 'One slider, one number',
  steps: ['base', 'double'],
  master: { section: 'Live models' },
  notes: 'Drag the handle: the heat follows I squared times R. Double click returns the handle to the value of the step.',
  component: () => (
    <Frame title="Double the current, quadruple the heat">
      <Model of={heating} steps={{ base: { current: 100 }, double: { current: 200 } }}>
        <Stack gap={4} grow>
          <Columns cols="1.2:1" gap={5} grow align="center">
            <Stack gap={5}>
              <Tex size="large" tex={String.raw`Q = I^{2}R`} />
              <Slider input="current" marks={[{ value: 30, label: 'home charger' }, { value: 150, label: 'fast charger' }]} />
            </Stack>
            <Readout output="heat" size="hero" label="Heat in the module" vs="base" />
          </Columns>
          <SampleNote>Module resistance 8 milliohm is invented.</SampleNote>
        </Stack>
      </Model>
    </Frame>
  ),
})
