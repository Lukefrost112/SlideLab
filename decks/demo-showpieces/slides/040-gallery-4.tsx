import { defineSlide } from 'slidelab'
import { Grid, Tile } from '../components/Tile.tsx'
import { LensBody } from '../components/TileBodies.tsx'

export default defineSlide({
  title: 'Showpieces: pick a number (4)',
  steps: ['menu'],
  transition: 'fade',
  notes: 'The fourth page of the menu.',
  component: () => (
    <Grid kicker="SHOWPIECES  19">
      <Tile n={19} title="A glass lens finds the hot cell" to="lens" loop={{ steps: ['a', 'b', 'c'], hold: [1.6, 2.2, 2.2], still: 'a' }}><LensBody /></Tile>
    </Grid>
  ),
})
