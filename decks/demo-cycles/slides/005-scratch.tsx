import { defineSlide, Frame, Loop, refrigeration } from 'slidelab'

const cycle = refrigeration({ fluid: 'R1234yf', evaporating: -8, condensing: 48, superheat: 5, subcooling: 5, efficiency: 0.7, massFlow: 0.02 })

export default defineSlide({
  title: 'Scratch',
  steps: ['all', 'comp'],
  component: () => (
    <Frame title="Heat pump">
      <div style={{ width: 1696, height: 756 }}><Loop cycle={cycle} focus={{ all: 'all', comp: 'compressor' }} points="values" marker /></div>
    </Frame>
  ),
})
