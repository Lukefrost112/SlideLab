import { Code, defineSlide, Frame } from 'slidelab'

const code = `function energy(power, hours) {
  // kilowatt-hours
  const kwh = power * hours
  return kwh * 3.6e6 // joules
}

console.log(energy(0.1, 1))`

export default defineSlide({
  title: 'Code',
  steps: ['all', 'units', 'convert'],
  master: { section: 'Media' },
  component: () => (
    <Frame title="One function, three lines">
      <Code code={code} lang="javascript" title="energy.js" numbers lines={{ all: [1, 2, 3, 4, 5, 6, 7], units: [2, 3], convert: [4] }} />
    </Frame>
  ),
})
