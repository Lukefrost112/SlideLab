import { defineSlide, Frame } from 'slidelab'

export default defineSlide({
  title: 'Text, a list and a link',
  component: () => (
    <Frame title="Plain text slide">
      <p style={{ margin: 0, fontSize: 'var(--text-body)', color: 'var(--color-muted)', maxWidth: 1300 }}>
        A slide is a deterministic function of step and time. Presenting plays it; inspect and export seek it.
      </p>
      <ul style={{ fontSize: 'var(--text-body)', lineHeight: 1.5, paddingLeft: 'var(--space-4)' }}>
        <li>Sharp, selectable text in the PDF</li>
        <li>Every pixel traced to a source line</li>
        <li>No network needed to present</li>
      </ul>
      <p style={{ margin: 0, fontFamily: 'var(--font-mono)', fontWeight: 500, fontSize: 'var(--text-small)', color: 'var(--color-accent-2)' }}>npx lab export stage1</p>
      <p style={{ fontSize: 'var(--text-small)' }}>
        Read more at <a href="https://example.com/slidelab" style={{ color: 'var(--color-accent)' }}>example.com/slidelab</a>
      </p>
    </Frame>
  ),
})
