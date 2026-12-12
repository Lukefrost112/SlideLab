import { defineSlide, Slide } from 'slidelab'
import { Thermo } from '../components/thermo.tsx'
import { SCORE } from '../components/score.ts'
import { PackStage } from '../components/PackStage.tsx'
import { Swap } from '../components/Swap.tsx'

// 3D slide 2 of 4. Same box as the title; states: assembled, exploded (with part labels), plate (the coolant plate in focus).
export default defineSlide({
  title: SCORE.pack.title,
  master: { section: SCORE.pack.section, tone: SCORE.pack.tone },
  transition: 'iris',
  steps: [
    { id: 'assembled', notes: 'Here is the pack, closed. It is a sealed box holding many cells wired together.' },
    { id: 'exploded', notes: 'Take it apart: a lid, the cells in modules, the strips that join them, the controller, a coolant plate, and the tray they all sit in.' },
    { id: 'plate', notes: 'The part that matters for heat is the coolant plate. It sits under the cells, and liquid runs through it.' },
  ],
  component: () => (
    <Slide tone={SCORE.pack.tone} bleed>
      <Thermo slide="pack" />
      <PackStage left={720} top={64} width={1136} height={952} states={{ assembled: 'assembled', exploded: 'exploded', plate: 'plate in focus' }} note="Part labels in the exploded state: lid, modules, busbars, controller, coolant plate, tray" />
      <div className="sc-abs" style={{ left: 232, top: 112, width: 470 }}>
        <Swap
          items={[
            { at: 'assembled', node: <div><h1 className="sc-h" style={{ fontSize: 96 }}>A box of cells.</h1><p className="sc-p" style={{ marginTop: 32 }}>Hundreds to thousands, wired together and sealed in a case.</p></div> },
            { at: 'exploded', node: <div><h1 className="sc-h" style={{ fontSize: 96 }}>Take it apart.</h1><p className="sc-p" style={{ marginTop: 32 }}>Each part makes current, carries it, or removes heat.</p></div> },
            { at: 'plate', node: <div><h1 className="sc-h" style={{ fontSize: 96 }}>The plate.</h1><p className="sc-p" style={{ marginTop: 32 }}>It sits under the cells. Liquid runs through it and takes the heat.</p></div> },
          ]}
        />
      </div>
    </Slide>
  ),
})
