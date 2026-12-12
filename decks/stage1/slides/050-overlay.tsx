import { defineSlide, Frame } from 'slidelab'

// A light translucent panel over live text, nothing else: no gradient text, no blend modes.
// The picture then shows the text tinted by the panel; a PDF text layer on top would draw it untinted,
// a colour error far smaller than the anti-aliasing noise of a whole tile. The export must still notice.
export default defineSlide({
  title: 'A light overlay over text',
  component: () => (
    <Frame title="Overlay over text">
      <p style={{ position: 'absolute', left: 0, top: 100, margin: 0, fontSize: 'var(--text-heading)', color: 'var(--color-fg)' }}>
        Text under a light panel
      </p>
      <div
        data-lab-allow="text-overlap"
        style={{ position: 'absolute', left: 200, top: 80, width: 700, height: 130, background: 'rgba(251, 146, 60, 0.25)', borderRadius: 'var(--radius)' }}
      />
    </Frame>
  ),
})
