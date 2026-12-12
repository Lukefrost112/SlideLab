import { gsap } from 'gsap'
import { useEffect, useRef } from 'react'
import { defineSlide, Frame, Reveal, useMotion, useStepValue } from 'slidelab'
import styles from './020-steps.module.css'

function Steps() {
  const marker = useMotion(useStepValue({ first: 0, second: 560, third: 1120 }))
  const hue = useMotion(useStepValue({ first: 200, third: 320 }))
  const title = useRef<HTMLDivElement>(null)
  const orbit = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from(title.current, { y: -30, opacity: 0, duration: 0.8 }) // finite: settles to its end state
      gsap.to(orbit.current, { rotation: 360, duration: 6, ease: 'none', repeat: -1 }) // infinite: sits at the poster time
    })
    return () => ctx.revert()
  }, [])

  return (
    <Frame title="Three steps">
      <div ref={title} style={{ fontSize: 'var(--text-heading)' }}>Each step settles</div>
      <div style={{ position: 'absolute', left: 0, top: 160, width: 1300, height: 8, background: 'var(--color-surface)', borderRadius: 4 }} />
      <div
        style={{
          position: 'absolute', left: 0, top: 130, width: 72, height: 72, borderRadius: 16,
          transform: `translateX(${marker}px)`, background: `hsl(${hue} 90% 60%)`,
        }}
      />
      <div style={{ position: 'absolute', left: 0, top: 300, display: 'flex', gap: 'var(--space-4)', alignItems: 'center' }}>
        <div className={styles.pulseDot} />
        <div ref={orbit} style={{ width: 120, height: 120, position: 'relative' }}>
          <div style={{ position: 'absolute', left: 48, top: 0, width: 24, height: 24, borderRadius: '50%', background: 'var(--color-accent)' }} />
        </div>
      </div>
      <div style={{ position: 'absolute', left: 0, top: 500, fontSize: 'var(--text-body)', lineHeight: 1.6 }}>
        <Reveal at="second">
          <div>Second: this line appears</div>
        </Reveal>
        <Reveal at="third">
          <div style={{ color: 'var(--color-accent)' }}>Third: and so does this one</div>
        </Reveal>
      </div>
    </Frame>
  )
}

export default defineSlide({
  title: 'Steps and motion',
  steps: ['first', 'second', 'third'],
  pdf: 'all',
  component: Steps,
})
