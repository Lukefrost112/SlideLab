import { defineSlide } from 'slidelab'
import { Grid, Tile } from '../components/Tile.tsx'
import { AssembleBody, CurtainBody, TypeBody } from '../components/TileBodies.tsx'

export default defineSlide({
  title: 'Showpieces: pick a number (3)',
  steps: ['menu'],
  transition: 'fade',
  notes: 'The third page of the menu.',
  component: () => (
    <Grid kicker="SHOWPIECES  13-15">
      <Tile n={13} title="Type that moves" to="kinetic" loop={{ steps: ['a', 'b', 'c'], hold: [2.2, 2.8, 3], still: 'c' }}><TypeBody /></Tile>
      <Tile n={14} title="Parts fly together" to="assemble" loop={{ steps: ['a', 'b'], hold: [1.4, 3], still: 'b' }}><AssembleBody /></Tile>
      <Tile n={15} title="Curtains open on the answer" to="curtain" loop={{ steps: ['a', 'b'], hold: [1.2, 3], still: 'b' }}><CurtainBody /></Tile>
    </Grid>
  ),
})
