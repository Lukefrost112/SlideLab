import { defineSlide, Frame, Grid, LinkCard } from 'slidelab'

export default defineSlide({
  title: 'Link cards',
  master: { section: 'Pages' },
  component: () => (
    <Frame title="Keep reading">
      <Grid cols={2} gap={5} grow style={{ alignContent: 'center' }}>
        <LinkCard title="Project page" description="Slides, data and the report." href="https://example.org/energy-demo" />
        <LinkCard title="Data sheet" description="Sample values, in a table." href="https://example.org/energy-demo/data" />
      </Grid>
    </Frame>
  ),
})
