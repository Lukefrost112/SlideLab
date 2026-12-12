import { buildJourney, defineSlide, HeatLegend, Kicker, PartLabel, Rig, Scene, Title, titleDelay, useMotion, useStep, useStepValue } from 'slidelab'
import { CELL_TEMPERATURE } from '../components/cell.ts'
import { journey } from '../components/journey.ts'

function Heading(p: { at: string; until?: string; kicker: string; title: string }) {
  const step = useStep()
  const on = step.reached(p.at) && !(p.until && step.reached(p.until)) ? 1 : 0
  const shown = useMotion(useStepValue({ [step.id]: on }, { duration: on ? 0.6 : 0.16, get delay() { return on ? titleDelay() : 0 } }))
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: '100%', display: 'flex', flexDirection: 'column', gap: 20, opacity: shown, transform: `translateY(${12 * (1 - shown)}px)`, visibility: shown === 0 ? 'hidden' : undefined }}>
      <Kicker>{p.kicker}</Kicker>
      <Title size="heading">{p.title}</Title>
    </div>
  )
}

export default defineSlide({
  title: 'From the pack to one cell',
  steps: ['pack', 'section', 'module', 'cell', 'heat'],
  pdf: 'all',
  master: false,
  component: () => (
    <>
      <Scene frame={{ left: 0.3, right: 0.2 }}>
        <Rig rig={journey} object={() => buildJourney()} state={{ pack: 'pack', section: 'section', module: 'module', cell: 'cell', heat: 'heat' }} />
        <PartLabel part="cellCan" at="cell" side="right">Steel can</PartLabel>
        <PartLabel part="cellAnode" at="cell" side="right">Anode</PartLabel>
        <PartLabel part="cellSeparator" at="cell" side="right">Separator</PartLabel>
        <PartLabel part="cellCathode" at="cell" side="right">Cathode</PartLabel>
      </Scene>
      <div style={{ position: 'absolute', left: 'var(--margin)', top: 'var(--margin)', width: 520 }}>
        <Heading at="pack" until="section" kicker="Traction battery" title="A pack of 2310 cells" />
        <Heading at="section" until="module" kicker="Section" title="Cut through a row of modules" />
        <Heading at="module" until="cell" kicker="One module" title="231 cells share one holder" />
        <Heading at="cell" until="heat" kicker="One cell" title="A steel can around a rolled sandwich" />
        <Heading at="heat" kicker="Inside the cell" title="The core runs hottest" />
      </div>
      <div style={{ position: 'absolute', left: 'var(--margin)', bottom: 'var(--margin)' }}>
        <HeatLegend range={CELL_TEMPERATURE.range} ramp={CELL_TEMPERATURE.ramp} unit={CELL_TEMPERATURE.unit} label="Cell temperature" height={260} at="heat" />
      </div>
    </>
  ),
})
