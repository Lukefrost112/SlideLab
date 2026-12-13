// The one list: topic, slide (its file name without the number) and name, in order. The number people say is the place in this list.
// The contents page, the label on each slide and the test all read it.

export const LIST = [
  { topic: 'Opening', id: 'one-number', name: 'One number, live' },
  { topic: 'Opening', id: 'gauge', name: 'Temperature dial' },
  { topic: 'Opening', id: 'units', name: 'Counting cells' },
  { topic: 'Inside a battery', id: 'journey', name: 'From pack to cell (3D)' },
  { topic: 'Inside a battery', id: 'cell', name: 'Round cell (3D)' },
  { topic: 'Inside a battery', id: 'prismatic', name: 'Flat cell (3D)' },
  { topic: 'Inside a battery', id: 'pouch', name: 'Pouch cell (3D)' },
  { topic: 'Inside a battery', id: 'hierarchy', name: 'Cell, module, pack' },
  { topic: 'Inside a battery', id: 'scatter', name: 'Chemistries compared' },
  { topic: 'Where heat comes from', id: 'worked', name: 'Worked example' },
  { topic: 'Where heat comes from', id: 'curve', name: 'Heating up, live' },
  { topic: 'Where heat comes from', id: 'stacked-bars', name: 'Heat by charging speed' },
  { topic: 'The way out for heat', id: 'network', name: 'Resistance network' },
  { topic: 'The way out for heat', id: 'heat-path', name: 'Degrees lost on the way' },
  { topic: 'The way out for heat', id: 'layers', name: 'Layer by layer' },
  { topic: 'Too cold, too hot', id: 'zones', name: 'Temperature zones' },
  { topic: 'Too cold, too hot', id: 'heatmap', name: 'Ageing heat map' },
  { topic: 'Too cold, too hot', id: 'cells', name: 'Uneven row of cells, live' },
  { topic: 'Thermal runaway', id: 'stages', name: 'Stage by stage' },
  { topic: 'Thermal runaway', id: 'balance', name: 'Made against taken away' },
  { topic: 'Air and liquid cooling', id: 'pack', name: 'Coolant in the pack (3D)' },
  { topic: 'Air and liquid cooling', id: 'before-after', name: 'Before and after' },
  { topic: 'Air and liquid cooling', id: 'two-inputs', name: 'Two sliders, live' },
  { topic: 'Melting wax', id: 'pcm', name: 'Wax between cells (3D)' },
  { topic: 'Melting wax', id: 'melting', name: 'Flat while it melts, live' },
  { topic: 'Heat pump and machines', id: 'circuit', name: 'Heat pump circuit' },
  { topic: 'Heat pump and machines', id: 'linked', name: 'Circuit and diagram together' },
  { topic: 'Heat pump and machines', id: 'cop', name: 'Cold day, live' },
  { topic: 'Heat pump and machines', id: 'reversible', name: 'Heating or cooling' },
  { topic: 'Heat pump and machines', id: 'specimens', name: 'Machines and their symbols' },
  { topic: 'Heat pump and machines', id: 'phase-plot', name: 'Work as an area' },
  { topic: 'Comparing two cars', id: 'matrix', name: 'Comparison table' },
  { topic: 'Comparing two cars', id: 'zoom', name: 'Zoom into a detail' },
  { topic: 'Ending', id: 'key-idea', name: 'One sentence' },
  { topic: 'Ending', id: 'question', name: 'Ask the room' },
] as const

export type TourId = (typeof LIST)[number]['id']
export const numberOf = (id: TourId): number => LIST.findIndex((x) => x.id === id) + 1
export const TOPICS: string[] = [...new Set(LIST.map((x) => x.topic))]
