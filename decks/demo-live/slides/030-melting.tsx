import { Band, Columns, defineSlide, Frame, Line, Model, Plot, Readout, Rule, Slider, Stack, useModel } from 'slidelab'
import { LIMIT, melting } from '../components/pack.ts'
import { SampleNote } from '../components/Sample.tsx'

function Curves() {
  const { outputs: o } = useModel(melting)
  return (
    <Plot
      x={{ label: 'Time', unit: 'min', domain: [0, 60], ticks: 6 }}
      y={{ label: 'Module temperature', unit: '°C', domain: [20, 80], ticks: 6 }}
      title="Temperature of the module against time with and without wax; the curve with wax is flat while the wax melts"
    >
      {o.meltStart !== null && o.meltEnd !== null && <Band x={[o.meltStart / 60, o.meltEnd / 60]} label="Wax melting" />}
      <Rule y={LIMIT} color="danger" labelAt="start" label={`Limit ${LIMIT} °C`} />
      <Line data={o.without} color="muted" dashed label="No wax" />
      <Line data={o.curve} color="accent" label="With wax" />
    </Plot>
  )
}

export default defineSlide({
  title: 'With and without a melting material',
  steps: ['bare', 'wax', 'more'],
  master: { section: 'Live models' },
  component: () => (
    <Frame title="Melting wax holds the temperature flat">
      <Model of={melting} steps={{ bare: { wax: 0 }, wax: { wax: 0.5 }, more: { wax: 1 } }}>
        <Columns cols="1:1.9" gap={5} grow align="stretch">
          <Stack gap={4} justify="between">
            <Stack gap={4}>
              <Readout output="plateau" scale={1 / 60} unit="min" none="none" size="large" label="Flat for" />
              <Readout output="reach" scale={1 / 60} unit="min" none="over 60" size="medium" label={`Reaches ${LIMIT} \u00b0C after`} vs="bare" />
            </Stack>
            <Slider input="wax" ticks={5} />
          </Stack>
          <Stack gap={3} grow>
            <Curves />
            <SampleNote>Constant 200 W. Wax data (200 kJ/kg, melts at 40 °C) is invented.</SampleNote>
          </Stack>
        </Columns>
      </Model>
    </Frame>
  ),
})
