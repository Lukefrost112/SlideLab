import { defineSlide } from 'slidelab'

export default defineSlide({
  title: 'text-overlap',
  component: () => (
    <>
      <p style={{ position: 'absolute', left: 200, top: 400, margin: 0 }}>First line of text</p>
      <p style={{ position: 'absolute', left: 260, top: 410, margin: 0 }}>Second line on top of it</p>
    </>
  ),
})
