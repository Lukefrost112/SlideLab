import { defineSlide, Frame, Grid, Stat } from 'slidelab'

export default defineSlide({
  title: 'Stats',
  steps: ['start', 'count'],
  master: { section: 'Sources' },
  component: () => (
    <Frame title="Three numbers to remember">
      <Grid cols={3} gap={5} align="start" grow style={{ alignContent: "center" }}>
        <Stat value={1361} unit="W/m²" at="count" label="sunlight above the atmosphere" size={170} tone="card" />
        <Stat value={250} unit="Wh/kg" at="count" label="a modern lithium-ion cell" size={170} tone="card" note="Sample value, typical range 200 to 270" />
        <Stat value={46} unit="MJ/kg" at="count" label="petrol, burnt" size={170} tone="card" />
      </Grid>
    </Frame>
  ),
})
