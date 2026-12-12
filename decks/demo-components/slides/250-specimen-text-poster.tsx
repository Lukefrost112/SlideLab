import { defineSlide } from 'slidelab'
import { SpecimenText } from '../components/Specimen.tsx'

export default defineSlide({
  title: 'Specimen text: poster',
  master: false,
  component: () => <SpecimenText theme="poster" number={25} />,
})
