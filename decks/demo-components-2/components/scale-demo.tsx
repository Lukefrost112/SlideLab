import { Scale, Slide, Title } from 'slidelab'
import { Sample } from './Sample.tsx'

export function ScaleDemo() {
  return (
    <Slide>
      <Title size="heading">From a speck of active material to a whole pack</Title>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <Scale
          unit="m"
          ratio={{ from: 'Particle', to: 'Pack', at: 'ratio' }}
          title="Sizes from a particle to a pack on a logarithmic scale"
          things={[
            { name: 'Particle', value: 5e-6, at: 'inside' },
            { name: 'Electrode layer', value: 8e-5, at: 'inside' },
            { name: 'Cell thickness', value: 7e-3, at: 'cell' },
            { name: 'Cell height', value: 0.07, at: 'cell' },
            { name: 'Module', value: 0.4, at: 'pack' },
            { name: 'Pack', value: 2.2, at: 'pack' },
          ]}
        />
      </div>
      <Sample>invented sizes</Sample>
    </Slide>
  )
}
