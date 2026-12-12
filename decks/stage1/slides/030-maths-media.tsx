import { defineSlide, Frame, Tex } from 'slidelab'
import photo from '../assets/photo.jpg'

// This slide is hard on the PDF export on purpose: gradient text, and a translucent panel over live text.
export default defineSlide({
  title: 'Maths, a picture and overlays',
  component: () => (
    <Frame title="Maths and media">
      <div style={{ fontSize: 'var(--text-heading)' }}>
        <Tex tex="e^{i\pi} + 1 = 0 \qquad \int_0^1 x^2\,dx = \tfrac{1}{3}" />
      </div>
      <img
        src={photo}
        alt="Soft colour field standing in for a photograph"
        style={{ position: 'absolute', right: 0, top: 120, width: 640, height: 400, objectFit: 'cover', borderRadius: 'var(--radius)' }}
      />
      <div
        style={{
          position: 'absolute', left: 0, top: 200, fontSize: 120, fontWeight: 800, lineHeight: 1,
          background: 'linear-gradient(90deg, var(--color-accent), var(--color-accent-2))',
          WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
        }}
      >
        Gradient
      </div>
      <p style={{ position: 'absolute', left: 0, top: 380, margin: 0, width: 900, fontSize: 'var(--text-body)', lineHeight: 1.4 }}>
        This sentence sits partly under a translucent panel, so the PDF text layer would be drawn on top of it.
      </p>
      <div
        data-lab-allow="text-overlap"
        style={{
          position: 'absolute', left: 280, top: 360, width: 700, height: 130,
          background: 'rgba(244, 114, 182, 0.45)', borderRadius: 'var(--radius)',
        }}
      />
    </Frame>
  ),
})
