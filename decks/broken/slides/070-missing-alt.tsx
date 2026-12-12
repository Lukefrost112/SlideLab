import { defineSlide } from 'slidelab'

const dot = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs='

export default defineSlide({
  title: 'missing-alt',
  component: () => <img src={dot} style={{ position: 'absolute', left: 200, top: 400, width: 200, height: 200, background: '#38bdf8' }} />,
})
