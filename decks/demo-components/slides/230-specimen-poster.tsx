import { defineSlide } from 'slidelab'
import { Specimen } from '../components/Specimen.tsx'

export default defineSlide({
  title: 'Specimen: poster',
  master: false,
  component: () => <Specimen theme="poster" number={23} />,
})
