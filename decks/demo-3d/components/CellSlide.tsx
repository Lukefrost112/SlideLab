import { buildCell, Dimension, HeatLegend, Kicker, PartLabel, Rig, Scene, Title } from 'slidelab'
import type { CellKind } from 'slidelab'
import { CELL_TEMPERATURE, cellRig, cellSize } from './cell.ts'

const rigs = new Map<CellKind, ReturnType<typeof cellRig>>()
const rigOf = (k: CellKind) => rigs.get(k) ?? (rigs.set(k, cellRig(k)), rigs.get(k)!)

/** One cell of the given shape: whole, taken apart, cut, and with the heat inside. */
export function CellSlide(p: { kind: CellKind; kicker: string; title: string; case: string; case2?: string }) {
  const rig = rigOf(p.kind)
  const pouch = p.kind === 'pouch'
  const flat = p.kind !== 'cylindrical' // the heat step shows one colour map on the cut face: the layers are not told apart there
  const { w, h, t } = cellSize[p.kind]
  const body = pouch ? 'pouch' : 'can'
  const z = p.kind === 'cylindrical' ? 0 : t / 2 + 0.002 // on the front of the case, where the camera sees it
  const gap = 0.008
  return (
    <>
      <Scene frame={{ left: 0.3, right: 0.2 }}>
        <Rig rig={rig} object={() => buildCell({ kind: p.kind })} state={{ whole: 'whole', apart: 'apart', cut: 'cut', heat: 'heat' }} />
        <Dimension part={body} from={[w / 2 + gap, 0, z]} to={[w / 2 + gap, h, z]} at="whole" until="apart" />
        <Dimension part={body} from={[-w / 2, h + gap, z]} to={[w / 2, h + gap, z]} at="whole" until="apart" />
        <PartLabel part={body} at="cut" side="right">{p.case}</PartLabel>
        <PartLabel part="anode" at="cut" until={flat ? 'heat' : undefined} side="right">Anode</PartLabel>
        <PartLabel part="separator" at="cut" until={flat ? 'heat' : undefined} side="right">Separator</PartLabel>
        <PartLabel part="cathode" at="cut" until={flat ? 'heat' : undefined} side="right">Cathode</PartLabel>
        <PartLabel part="electrodes" at="apart" until="cut" side="right">Layers</PartLabel>
        {!pouch && <PartLabel part="vent" at="apart" until="cut" side="right">Vent</PartLabel>}
        <PartLabel part="positiveTerminal" at="apart" until="cut" side="right">Positive terminal</PartLabel>
        <PartLabel part="negativeTerminal" at="apart" until="cut" side="right">Negative terminal</PartLabel>
      </Scene>
      <div style={{ position: 'absolute', left: 'var(--margin)', top: 'var(--margin)', width: 520, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Kicker>{p.kicker}</Kicker>
        <Title size="heading">{p.title}</Title>
      </div>
      <div style={{ position: 'absolute', left: 'var(--margin)', bottom: 'var(--margin)' }}>
        <HeatLegend range={CELL_TEMPERATURE.range} ramp={CELL_TEMPERATURE.ramp} unit={CELL_TEMPERATURE.unit} label="Cell temperature" height={260} at="heat" />
      </div>
    </>
  )
}
