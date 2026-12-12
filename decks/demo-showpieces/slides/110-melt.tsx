import { defineSlide, Melt, SplitText } from 'slidelab'

const label = { position: 'absolute', left: 96, top: 80, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.08em', color: 'var(--color-fg)' } as const
const cap = { position: 'absolute', left: 96, bottom: 72, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-small)', letterSpacing: '0.06em', color: 'var(--color-fg)' } as const

export default defineSlide({
  title: 'Phase change: a solid melts',
  steps: ['solid', 'melting', 'liquid'],
  transition: 'fade',
  notes: 'A solid word lets go from the top, in streaks. The drops fall into a puddle that rises and settles. Going back freezes it again. Melting ice takes 334 kJ per kilogram without getting warmer.',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Melt text="ICE" size={560} at={[0.5, 0.4]} values={{ solid: 0, melting: 0.5, liquid: 1 }} duration={4} />
      <p style={label}>02 / MELT</p>
      <SplitText as="p" at="solid" until="melting" by="chars" effect="fade" style={cap}>SOLID: THE ATOMS STAY IN PLACE</SplitText>
      <SplitText as="p" at="melting" until="liquid" by="chars" effect="fade" style={cap}>AT 0 °C IT TAKES 334 KJ PER KG TO LET GO, AND THE TEMPERATURE DOES NOT RISE</SplitText>
      <SplitText as="p" at="liquid" by="chars" effect="fade" style={cap}>LIQUID: SAME ATOMS, FREE TO FLOW</SplitText>
    </div>
  ),
})
