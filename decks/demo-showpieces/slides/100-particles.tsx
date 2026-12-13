import { defineSlide, Particles, SplitText } from 'slidelab'
import { model } from '../components/models.ts'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)' } as const
const cap = { position: 'absolute', left: 96, bottom: 72, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.06em', color: 'var(--color-fg)' } as const

export default defineSlide({
  title: 'A word becomes the thing it names',
  steps: ['dust', 'word', 'cell', 'pack', 'chart', 'end'],
  transition: 'fade',
  notes: 'Dots gather into a word, the word turns into the object it names, the object into a pack, the pack into a chart, and the chart into plain sharp text.',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Particles
        count={100000}
        size={3.4}
        shapes={{
          dust: 'scatter',
          word: { text: 'CELL', size: 780, weight: 800 },
          cell: { ...model('cell'), paint: 'model', height: 880, label: 'A cylindrical battery cell', yaw: 0.6 },
          pack: { ...model('pack'), paint: 'model', height: 800, width: 1500, pitch: 0.38, label: 'A pack of twelve cells', yaw: 0.3 },
          chart: { chart: 'bars', values: [100, 96, 91, 85, 78, 70], labels: ['0', '200', '400', '600', '800', '1000'], label: 'Capacity falls as cycles add up' },
          end: { text: 'Heat\nshortens\nlife.', size: 260, sharp: true, lineHeight: 0.98 },
        }}
      />
      <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 200, background: 'linear-gradient(to top, var(--color-bg) 30%, transparent)' }} />
      <p data-lab-allow="contrast" style={label}>01 / DOTS</p>
      <SplitText as="p" at="word" until="cell" by="chars" effect="fade" style={cap}>EACH DOT IS ONE PIXEL OF A LETTER</SplitText>
      <SplitText as="p" at="cell" until="pack" by="chars" effect="fade" style={cap}>THE SAME DOTS, ON A SURFACE IN 3D</SplitText>
      <SplitText as="p" at="pack" until="chart" by="chars" effect="fade" style={cap}>TWELVE CELLS, ONE PACK</SplitText>
      <SplitText as="p" at="chart" until="end" by="chars" effect="fade" style={cap}>CAPACITY AFTER N CYCLES (ILLUSTRATIVE)</SplitText>
    </div>
  ),
})
