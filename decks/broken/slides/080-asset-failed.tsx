import { defineSlide } from 'slidelab'

export default defineSlide({
  title: 'asset-failed',
  component: () => <img src="/assets/does-not-exist.png" alt="A picture that is not there" style={{ position: 'absolute', left: 200, top: 400, width: 300, height: 200 }} />,
})
