import { Battery, Flame, Sun } from 'lucide-react'
import { Callout, Columns, Compare, defineSlide, Frame, Icon, Panel, Quote, Stack, Text } from 'slidelab'

export default defineSlide({
  title: 'Callout, quote, compare',
  steps: ['before', 'after'],
  master: { section: 'Blocks' },
  component: () => (
    <Frame title="Small blocks that carry one idea">
      <Columns cols="1:1" gap={5} grow>
        <Stack gap={4}>
          <Callout kind="warning" title="Careful">A cell stored full loses capacity faster than one stored half charged.</Callout>
          <Callout kind="good" at="after">Half charge and a cool room: the usual advice.</Callout>
          <Stack direction="row" gap={4}>
            <Icon icon={Sun} size={72} />
            <Icon icon={Battery} size={72} />
            <Icon icon={Flame} size={72} color="var(--color-danger)" />
          </Stack>
        </Stack>
        <Stack gap={4} justify="between">
          <Compare before={<Text>4.2 V, left in a hot car</Text>} after={<Text>3.8 V, left on a shelf</Text>} beforeLabel="Ages quickly" afterLabel="Ages slowly" at="after" />
          <Panel tone="dark">
            <Quote size="body" cite="Every battery datasheet">Do not charge below zero degrees.</Quote>
          </Panel>
        </Stack>
      </Columns>
    </Frame>
  ),
})
