import { Text } from 'slidelab'

/** Every number in this deck is invented for the demo; each slide says so. */
export function SampleNote(props: { children?: string }) {
  return <Text size="small" muted>{`Sample data, not measured. ${props.children ?? ''}`}</Text>
}
