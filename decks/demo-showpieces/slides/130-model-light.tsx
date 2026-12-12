import { defineSlide, ModelStage, Reveal, SplitText } from 'slidelab'
import { model } from '../components/models.ts'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)', zIndex: 5 } as const
const cap = { position: 'absolute', left: 96, bottom: 72, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.06em', color: 'var(--color-fg)', zIndex: 5 } as const

// A big word that the model turns in front of and behind: it is real text, so it prints and reads.
const word = { position: 'absolute', left: 0, right: 0, top: 250, textAlign: 'center', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 520, lineHeight: 1, letterSpacing: '-0.04em', color: 'color-mix(in srgb, var(--color-fg) 16%, var(--color-bg))' } as const

export default defineSlide({
  title: 'Light runs through the model, the word passes behind it',
  steps: ['title', 'car', 'light', 'pack'],
  transition: 'fade',
  notes: 'The title turns into the pack. A light runs through it cell by cell. The big word sits between the back and the front of the model, so the model turns in front of it and behind it.',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <ModelStage
        count={100000}
        size={3}
        shapes={{
          title: { text: 'MODEL', size: 420, weight: 800 },
          car: { ...model('car'), paint: 'model', height: 560, width: 1300, yaw: 0.6, sway: 0.6, label: 'A car' },
          light: { ...model('car'), paint: 'model', height: 560, width: 1300, yaw: 0.6, sway: 0.6, label: 'A car', pulse: { axis: 'radial', speed: 0.25, width: 0.08 } },
          pack: { ...model('pack'), paint: 'model', height: 560, width: 1000, pitch: 0.38, yaw: 0.3, sway: 0.45, label: 'A pack of twelve cells', pulse: { axis: 'x', speed: 0.35, width: 0.1 } },
        }}
      >
        <Reveal at="car"><div data-lab-allow="contrast text-covered" style={word}>HEAT</div></Reveal>
      </ModelStage>
      <p data-lab-allow="contrast" style={label}>05 / MODEL</p>
      <SplitText as="p" at="car" until="light" by="chars" effect="fade" style={cap}>THE WORD SITS BETWEEN THE BACK AND THE FRONT OF THE CAR</SplitText>
      <SplitText as="p" at="light" until="pack" by="chars" effect="fade" style={cap}>LIGHT SPREADS FROM THE MIDDLE, PART BY PART</SplitText>
      <SplitText as="p" at="pack" by="chars" effect="fade" style={cap}>OR RUNS ALONG A PACK, CELL AFTER CELL</SplitText>
    </div>
  ),
})
