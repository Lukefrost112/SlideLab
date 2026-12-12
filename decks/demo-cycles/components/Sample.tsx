import { Text } from 'slidelab'

/** Every number in this deck comes from the property tables or is invented for the demo; each slide says which. */
export function SampleNote(props: { children?: string }) {
  return <Text size="small" muted>{`Sample data, not measured. ${props.children ?? ''}`}</Text>
}
