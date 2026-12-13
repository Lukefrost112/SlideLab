import { defineSlide } from 'slidelab'
import { Grid, Tile } from '../components/Tile.tsx'
import { LensBody } from '../components/TileBodies.tsx'
import { TransitionTile } from '../components/TransitionTile.tsx'

export default defineSlide({
  title: 'Showpieces: pick a number (4)',
  steps: ['menu'],
  transition: 'fade',
  notes: 'The fourth page of the menu.',
  component: () => (
    <Grid kicker="SHOWPIECES  19-22">
      <Tile n={19} title="A glass lens finds the hot cell" to="lens" loop={{ steps: ['a', 'b', 'c'], hold: [1.6, 2.2, 2.2], still: 'a' }}><LensBody /></Tile>
      <Tile n={20} title="The old page turns over" hint="open, then press next" to="fold-a" render={(p) => <TransitionTile kind="fold" playing={p} offset={0.6} />} />
      <Tile n={21} title="The next slide in squares" hint="open, then press next" to="pixels-a" render={(p) => <TransitionTile kind="pixels" playing={p} offset={0.2} />} />
      <Tile n={22} title="Ink spreads to the next" hint="open, then press next" to="ink-a" render={(p) => <TransitionTile kind="ink" playing={p} offset={0.8} />} />
    </Grid>
  ),
})
