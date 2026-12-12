import { defineSlide } from 'slidelab'
import photo from '../../stage1/assets/photo.jpg'

export default defineSlide({
  title: 'image-distorted',
  component: () => <img src={photo} alt="A picture squeezed into the wrong shape" style={{ position: 'absolute', left: 200, top: 300, width: 200, height: 600 }} />,
})
