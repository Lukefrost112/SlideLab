import { defineSlide, Frame, Tex } from 'slidelab'

export default defineSlide({
  title: 'Maths in steps',
  steps: ['start', 'sub', 'result'],
  master: { section: 'Maths' },
  component: () => (
    <Frame title="Working it out, one line at a time">
      <Tex
        size={92}
        lines={[
          { tex: String.raw`\term{E}{E} &= \term{P}{P}\,\term{t}{t}` },
          { tex: String.raw`&= 100\,\mathrm{W} \times 3600\,\mathrm{s}`, at: 'sub' },
          { tex: String.raw`&= 360\,000\,\mathrm{J}`, at: 'result' },
        ]}
        terms={{ E: { color: 'accent', label: 'energy' }, P: { color: 'accent-2', label: 'power' }, t: { color: 'positive', label: 'time' } }}
        focus={{ start: ['E', 'P', 't'], result: ['E'] }}
      />
    </Frame>
  ),
})
