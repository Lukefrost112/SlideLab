import { defineSlide } from 'slidelab'
import { Specimen } from '../components/Specimen.tsx'

export default defineSlide({
  title: 'Specimen: instrument',
  master: false,
  component: () => <Specimen theme="instrument" number={22} />,
})
