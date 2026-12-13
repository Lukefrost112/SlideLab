import { defineDeck } from 'slidelab'

// The same slides as demo-components-2 in the instrument theme (dark): `npx lab inspect demo-components-2-dark/<slide> --all-steps` finds what breaks on dark.
export default defineDeck({ title: 'More components demo, dark', hidden: true, theme: 'instrument', pdf: { maxMB: 30 } })
