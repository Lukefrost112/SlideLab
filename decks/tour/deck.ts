import { defineDeck } from 'slidelab'
import { TourMaster } from './components/Master.tsx'

// Everything there is to show, once each, by topic. The slides are the demo decks' own slides, not copies.
export default defineDeck({ title: 'Pick a number', theme: 'instrument', master: TourMaster, defaults: { transition: 'fade' }, pdf: { maxMB: 60, fileName: 'pick-a-number.pdf' } })
