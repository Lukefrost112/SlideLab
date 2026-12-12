import { KeyIdea, Kicker, Slide, Stack } from 'slidelab'
import { Sample } from './Sample.tsx'

export function KeyIdeaDemo() {
  return (
    <Slide tone="dark">
      <Stack gap={4} grow justify="center">
        <Kicker>The one thing to remember</Kicker>
        <KeyIdea text="A pack stays safe only if heat is *carried away* faster than it is *made*." keyAt="key" />
      </Stack>
      <Sample>invented sentence</Sample>
    </Slide>
  )
}
