import { defineSlide, Melt, ModelStage, Particles } from 'slidelab'
import { Grid, Tile } from '../components/Tile.tsx'
import { TransitionTile } from '../components/TransitionTile.tsx'
import { MiniLayers } from '../components/MiniLayers.tsx'
import { model } from '../components/models.ts'

// The menu: live pictures of what the showpieces do. Say the number you like; click or tap a tile to open it.

export default defineSlide({
  title: 'Showpieces: pick a number',
  steps: ['menu'],
  transition: 'fade',
  notes: 'A menu of live tiles. Each loops its effect. Click or tap a tile to open the full slide. Transition tiles open the slide before the move: press next.',
  component: () => (
    <Grid kicker="SHOWPIECES  1-6  (MORE ON THE NEXT SLIDE)">
      <Tile n={1} title="Dots turn into a thing" to="particles" loop={{ steps: ['dust', 'word', 'car'], hold: [1.8, 2.6, 3.6], still: 'car' }}>
        <Particles
          count={26000}
          size={2.7}
          duration={1.6}
          shapes={{
            dust: 'scatter',
            word: { text: 'CELL', size: 190, weight: 800 },
            car: { ...model('car', 25000), paint: 'model', height: 880, width: 1600, yaw: 0.6, sway: 0.5 },
          }}
        />
      </Tile>
      <Tile n={2} title="A word melts" to="melt" loop={{ steps: ['solid', 'melting', 'liquid'], hold: [1.6, 2.6, 2.4], still: 'melting' }}>
        <Melt text="ICE" size={200} at={[0.5, 0.4]} floor={0.88} drop={4.5} values={{ solid: 0, melting: 0.5, liquid: 1 }} duration={3} blobs={2500} />
      </Tile>
      <Tile n={3} title="Layers pull apart" to="parallax" loop={{ steps: ['stack', 'apart'], hold: [1.8, 3], still: 'apart' }}>
        <MiniLayers />
      </Tile>
      <Tile n={4} title="Light runs through a model" to="model-light" loop={{ steps: ['car', 'light'], hold: [1.5, 4], still: 'light' }}>
        <ModelStage
          count={30000}
          size={2.5}
          duration={1.4}
          shapes={{
            car: { ...model('car', 25000), paint: 'model', height: 800, width: 1500, yaw: 0.6, sway: 0.6 },
            light: { ...model('car', 25000), paint: 'model', height: 800, width: 1500, yaw: 0.6, sway: 0.6, pulse: { axis: 'radial', speed: 0.3, width: 0.09 } },
          }}
        >
          <div
            data-lab-allow="contrast text-covered"
            style={{ position: 'absolute', left: 0, right: 0, top: 60, textAlign: 'center', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 190, lineHeight: 1, color: 'color-mix(in srgb, var(--color-fg) 16%, var(--color-bg))' }}
          >
            HEAT
          </div>
        </ModelStage>
      </Tile>
      <Tile n={5} title="Dive into the next slide" hint="open, then press next" to="level-vehicle" render={(p) => <TransitionTile kind="dive" playing={p} offset={0.4} />} />
      <Tile n={6} title="The next slide rises" hint="open, then press next" to="level-pack" render={(p) => <TransitionTile kind="rise" playing={p} offset={1.1} />} />
    </Grid>
  ),
})
