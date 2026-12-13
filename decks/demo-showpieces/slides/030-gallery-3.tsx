import { defineSlide } from 'slidelab'
import { Grid, Tile } from '../components/Tile.tsx'
import { AssembleBody, CurtainBody, FlowBody, RetroBody, TypeBody, WindowBody } from '../components/TileBodies.tsx'

export default defineSlide({
  title: 'Showpieces: pick a number (3)',
  steps: ['menu'],
  transition: 'fade',
  notes: 'The third page of the menu.',
  component: () => (
    <Grid kicker="SHOWPIECES  13-18  (MORE ON THE NEXT SLIDE)">
      <Tile n={13} title="Type that moves" to="kinetic" loop={{ steps: ['a', 'b', 'c'], hold: [2.2, 2.8, 3], still: 'c' }}><TypeBody /></Tile>
      <Tile n={14} title="Parts fly together" to="assemble" loop={{ steps: ['a', 'b'], hold: [1.4, 3], still: 'b' }}><AssembleBody /></Tile>
      <Tile n={15} title="Curtains open on the answer" to="curtain" loop={{ steps: ['a', 'b'], hold: [1.2, 3], still: 'b' }}><CurtainBody /></Tile>
      <Tile n={16} title="Fly through a letter" to="type-window" loop={{ steps: ['a', 'b'], hold: [1.4, 2.4], still: 'a' }}><WindowBody /></Tile>
      <Tile n={17} title="Air flows round a cylinder" to="flow" loop={{ steps: ['a'], still: 'a' }}><FlowBody /></Tile>
      <Tile n={18} title="The same slide on old tape" to="retro" loop={{ steps: ['a', 'b', 'c'], hold: [1.4, 2, 2], still: 'b' }}><RetroBody /></Tile>
    </Grid>
  ),
})
