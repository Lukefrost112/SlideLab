import { defineSlide } from 'slidelab'
import { Specimen } from '../components/Specimen.tsx'

export default defineSlide({
  title: 'Specimen: signal',
  master: false,
  component: () => <Specimen theme="signal" number={21} />,
})
