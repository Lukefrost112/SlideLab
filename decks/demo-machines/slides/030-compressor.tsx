import { buildCompressor, defineSlide, FlowPath, HeatLegend, Kicker, PartLabel, Reveal, Rig, Scene, Title, useStep } from 'slidelab'
import { FLOW, FRAME, GAS, OUT, T_RANGE, compressor } from '../components/compressor.ts'

const CAPTION = {
  whole: 'Gas enters along the axis at the left and leaves through the pipe at the top.',
  apart: 'Casing, impeller, diffuser vanes and volute come apart along the shaft.',
  cut: 'The impeller throws the gas outward; the diffuser slows it; the volute collects it.',
  running: 'The impeller does the work: the gas leaves it fast, hot and swirling, then slows down and gains pressure.',
} as const

function Caption() {
  const step = useStep()
  return <div style={{ fontFamily: 'var(--font-sans)', fontSize: 30, lineHeight: 1.3, color: 'var(--color-fg)' }}>{CAPTION[step.id as keyof typeof CAPTION]}</div>
}

export default defineSlide({
  title: 'Compressor',
  steps: ['whole', 'apart', 'cut', 'running'],
  pdf: 'all',
  master: false,
  component: () => (
    <>
      <Scene frame={FRAME}>
        <Rig rig={compressor} object={() => buildCompressor()} state={{ whole: 'whole', apart: 'apart', cut: 'cut', running: 'running' }} />
        {FLOW.paths.map((path, i) => (
          <FlowPath key={i} path={path} bend={0.02} kind="particles" count={44} radius={0.011} seed={i + 1} rate={0.2} ramp="thermal" range={T_RANGE} value={FLOW.temperature(path)} at="running" />
        ))}
        <PartLabel part="volute" at="whole" until="apart" side="right">Volute</PartLabel>
        <PartLabel part="shroud" at="whole" until="apart" side="right">Casing</PartLabel>
        <PartLabel part="shroud" at="apart" until="cut" side="right">Casing</PartLabel>
        <PartLabel part="impeller" at="apart" until="cut" side="right">Impeller</PartLabel>
        <PartLabel part="vanes" at="apart" until="cut" side="right">Diffuser vanes</PartLabel>
        <PartLabel part="volute" at="apart" until="cut" side="right">Volute</PartLabel>
        <PartLabel part="impeller" at="cut" until="running" side="right">Impeller</PartLabel>
        <PartLabel part="vanes" at="cut" until="running" side="right">Diffuser vanes</PartLabel>
      </Scene>
      <div style={{ position: 'absolute', left: 'var(--margin)', top: 'var(--margin)', width: 520, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Kicker>Centrifugal compressor</Kicker>
        <Title size="heading">An impeller throws the gas outward, a volute collects it</Title>
        <Caption />
      </div>
      <div style={{ position: 'absolute', left: 'var(--margin)', bottom: 'var(--margin)', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <HeatLegend range={T_RANGE} ramp="thermal" unit="K" label="Gas temperature" height={200} at="running" />
        <Reveal at="running">
          <div style={{ fontFamily: 'var(--font-label)', fontSize: 26, lineHeight: 1.2, color: 'var(--color-muted)', width: 480 }}>
            Sample data: {GAS.t1} K and {GAS.p1 / 1000} kPa in, {Math.round(OUT.t2)} K out, pressure ratio {GAS.pressureRatio}
          </div>
        </Reveal>
      </div>
    </>
  ),
})
