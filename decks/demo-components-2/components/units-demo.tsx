import { Slide, Title, Units } from 'slidelab'
import { Sample } from './Sample.tsx'

export function UnitsDemo() {
  return (
    <Slide>
      <Title size="heading">How many cells are above their safe temperature?</Title>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <Units total={96} shape="cell" things="cells" title="Cells above their safe temperature, of 96 in the pack" filled={{ start: 0, warm: 7, hot: 24, fixed: 3 }} />
      </div>
      <Sample>invented counts</Sample>
    </Slide>
  )
}
