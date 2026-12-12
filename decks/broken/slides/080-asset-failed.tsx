import { defineSlide } from 'slidelab'

// Two ways to fail: an <img>, and an image that only CSS asks for (it is not an element, so nothing else would notice).
export default defineSlide({
  title: 'asset-failed',
  component: () => (
    <>
      <img src="/assets/does-not-exist.png" alt="A picture that is not there" style={{ position: 'absolute', left: 200, top: 400, width: 300, height: 200 }} />
      <div style={{ position: 'absolute', left: 700, top: 400, width: 300, height: 200, backgroundImage: 'url(/assets/does-not-exist-bg.png)' }} />
    </>
  ),
})
