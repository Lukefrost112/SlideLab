import { defineSlide, Frame, Grid, Reveal, Stat } from 'slidelab'

export default defineSlide({
  title: 'Three numbers',
  steps: [
    { id: 'first', notes: 'Start with the first number only. Let it sit for a moment.' },
    { id: 'second', notes: 'Now the second: it is the one people forget.' },
    { id: 'third', notes: 'The third closes the argument. Pause, then ask for questions.' },
  ],
  master: { section: 'Numbers' },
  component: () => (
    <Frame title="Three numbers to remember">
      <Grid cols={3} gap={5} align="start" grow style={{ alignContent: 'center' }}>
        <Stat value={1361} unit="W/m²" label="sunlight above the atmosphere" size={150} tone="card" />
        <Reveal at="second">
          <Stat value={250} unit="Wh/kg" label="a modern lithium-ion cell" size={150} tone="card" note="Sample value" />
        </Reveal>
        <Reveal at="third">
          <Stat value={46} unit="MJ/kg" label="petrol, burnt" size={150} tone="card" />
        </Reveal>
      </Grid>
    </Frame>
  ),
})
