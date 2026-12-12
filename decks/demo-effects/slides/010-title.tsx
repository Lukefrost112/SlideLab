import { defineSlide, Grain, MeshGradient, Morph, SplitText } from 'slidelab'

export default defineSlide({
  title: 'Title',
  component: () => (
    <div style={{ position: 'absolute', inset: 0 }}>
      <MeshGradient />
      <Grain amount={0.07} />
      <Morph id="kicker" as="p" style={{ position: 'absolute', left: 96, top: 88, margin: 0, fontFamily: 'var(--font-mono)', fontSize: 28, letterSpacing: '0.1em', color: 'var(--color-fg)' }}>
        SLIDELAB / EFFECTS
      </Morph>
      <Morph id="orb" style={{ position: 'absolute', left: 1240, top: 270, width: 520, height: 520, borderRadius: 260, background: 'var(--color-accent)', boxShadow: '0 60px 120px -40px rgba(255, 91, 53, 0.55)' }} />
      <Morph id="title" as="h1" style={{ position: 'absolute', left: 96, top: 330, width: 1120, margin: 0, fontSize: 152, lineHeight: 1, fontWeight: 800, letterSpacing: '-0.05em' }}>
        Slides that move with intent.
      </Morph>
      <SplitText as="p" by="words" effect="fade" delay={0.2} stagger={0.06} style={{ position: 'absolute', left: 100, top: 840, width: 1100, margin: 0, fontSize: 36, lineHeight: 1.35, color: 'var(--color-fg)', opacity: 0.86 }}>
        Transitions, morphs, type, surfaces and particles. One clock drives all of it.
      </SplitText>
    </div>
  ),
})
