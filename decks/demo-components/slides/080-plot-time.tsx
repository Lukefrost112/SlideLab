import { Area, defineSlide, Frame, Note, Plot } from 'slidelab'

// Sample data: month-by-month daylight hours and an invented solar yield, over two years.
const months = Array.from({ length: 25 }, (_, i) => {
  const t = Date.UTC(2023, i, 1)
  const season = Math.sin(((i - 3) / 12) * Math.PI * 2)
  return [t, Math.round((4.2 + 3.1 * season + (i > 12 ? 0.4 : 0)) * 10) / 10] as [number, number]
})

export default defineSlide({
  title: 'Time axis',
  steps: ['year1', 'both', 'peak'],
  master: { section: 'Charts' },
  component: () => (
    <Frame title="Sunshine follows the calendar">
      <Plot
        x={{ scale: 'time', domain: { year1: [Date.UTC(2023, 0, 1), Date.UTC(2023, 11, 31)], both: [Date.UTC(2023, 0, 1), Date.UTC(2024, 11, 31)] } }}
        y={{ label: 'Full-sun hours per day', domain: [0, 8], ticks: 4 }}
        title="Sample solar hours by month"
      >
        <Area data={months} />
        <Note x={Date.UTC(2024, 5, 1)} y={7.6} at="peak" dx={-60} dy={-4} anchor="end">Longest days in June</Note>
      </Plot>
    </Frame>
  ),
})
