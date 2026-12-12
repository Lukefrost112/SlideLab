import { Band, defineSlide, Frame, Line, Plot, Rule } from 'slidelab'

// Sample data, invented for the demo: cell voltage while discharging at three rates.
const hours = (rate: number, v0: number) => Array.from({ length: 11 }, (_, i) => {
  const t = (i / 10) * (2.4 / rate)
  return [Math.round(t * 100) / 100, Math.round((v0 - 0.55 * (i / 10) ** 2 - 0.22 * (i / 10) - (rate - 0.5) * 0.08) * 1000) / 1000] as [number, number]
})

export default defineSlide({
  title: 'Line plot',
  steps: ['slow', 'medium', 'fast', 'limit'],
  master: { section: 'Charts' },
  component: () => (
    <Frame title="A cell runs down faster when pushed harder">
      <Plot
        x={{ label: 'Time', unit: 'h', domain: [0, 5] }}
        y={{ label: 'Terminal voltage', unit: 'V', domain: [2.6, 4.2], ticks: 4 }}
        title="Three discharge curves for a sample cell"
      >
        <Band y={[2.6, 3]} label="Below the safe limit" color="danger" at="limit" />
        <Line data={hours(0.5, 4.1)} label="Gentle: 0.5C" at="slow" />
        <Line data={hours(1, 4.08)} label="Normal: 1C" at="medium" />
        <Line data={hours(2, 4.05)} label="Hard: 2C" at="fast" />
        <Rule y={3} label="Cut-off 3.0 V" at="limit" />
      </Plot>
    </Frame>
  ),
})
