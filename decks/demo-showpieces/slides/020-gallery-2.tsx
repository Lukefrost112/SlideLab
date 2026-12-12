import { defineSlide } from 'slidelab'
import { Grid, Tile } from '../components/Tile.tsx'
import { TransitionTile } from '../components/TransitionTile.tsx'

export default defineSlide({
  title: 'Showpieces: pick a number (2)',
  steps: ['menu'],
  transition: 'fade',
  notes: 'The second page of the menu.',
  component: () => (
    <Grid kicker="SHOWPIECES  7-12">
      <Tile n={7} title="Slides in a tower" hint="open, then press next" to="level-module" render={(p) => <TransitionTile kind="tower" playing={p} offset={0.3} />} />
      <Tile n={8} title="The old slide lifts off" hint="open, then press next" to="level-cell" render={(p) => <TransitionTile kind="lift" playing={p} offset={0.9} />} />
      <Tile n={9} title="The next slide drops in" hint="open, then press next" to="level-material" render={(p) => <TransitionTile kind="drop" playing={p} offset={1.5} />} />
    </Grid>
  ),
})
