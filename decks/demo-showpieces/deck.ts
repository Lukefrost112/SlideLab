import { defineDeck } from 'slidelab'

// Showpieces: the moments people remember. Each slide could open a talk.
export default defineDeck({ title: 'Showpieces', hidden: true, theme: 'poster', master: () => null, pdf: { maxMB: 30 } })
