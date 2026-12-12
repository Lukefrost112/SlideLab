import { defineSlide } from 'slidelab'
import { SpecimenText } from '../components/Specimen.tsx'

export default defineSlide({
  title: 'Specimen text: instrument',
  master: false,
  component: () => <SpecimenText theme="instrument" number={24} />,
})
