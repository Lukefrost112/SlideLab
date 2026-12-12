import type { Tone } from 'slidelab'

// The temperature score: for every slide, the temperature it is about at each step, its tone and its section.
// It drives the marker on the thermometer, the background and the master. Change a number here and the whole deck follows.
// Temperatures are rounded or invented for the story (sample data) and say so on the slides that show them.

export interface Score {
  title: string
  section: string
  tone: Tone // light: cool grey, dark: near black (the 3D pack in the dark), accent: deep warm (the hottest slide)
  band?: [number, number] // a bracket on the thermometer
  temps: [step: string, celsius: number][]
}

const score = <T extends Record<string, Score>>(x: T): T => x

export const SCORE = score({
  title: { title: 'Keeping a battery cool', section: 'Cover', tone: 'dark', temps: [['pack', 25]] },
  window: { title: 'The comfort window', section: 'Window', tone: 'light', band: [20, 40], temps: [['window', 30], ['cold', -8], ['hot', 55]] },
  heat: { title: 'Where heat comes from', section: 'Heat', tone: 'light', temps: [['law', 30], ['current', 30], ['resistance', 30], ['double', 52]] },
  pack: { title: 'The pack', section: 'Pack', tone: 'dark', temps: [['assembled', 28], ['exploded', 28], ['plate', 24]] },
  inside: { title: 'Inside a module', section: 'Pack', tone: 'dark', temps: [['cut', 30], ['field', 44]] },
  coolant: { title: 'The coolant at work', section: 'Cooling', tone: 'dark', temps: [['flow', 25], ['warms', 28], ['law', 28]] },
  ways: { title: 'Three ways to cool', section: 'Cooling', tone: 'light', band: [20, 40], temps: [['air', 48], ['liquid', 34], ['pcm', 38]] },
  phase: { title: 'Phase change', section: 'Cooling', tone: 'light', temps: [['solid', 28], ['melting', 35], ['liquid', 44]] },
  charge: { title: 'The heat of a fast charge', section: 'Fast charge', tone: 'accent', temps: [['sources', 58], ['sinks', 36]] },
  takeaway: { title: 'One idea', section: 'Take home', tone: 'light', band: [20, 40], temps: [['uneven', 48], ['even', 36]] },
  closing: { title: 'Keep it cool', section: 'End', tone: 'dark', temps: [['end', 25]] },
})

export type SlideKey = keyof typeof SCORE

export function scoreByTitle(title: string): Score | undefined {
  return Object.values(SCORE).find((s) => s.title === title)
}
