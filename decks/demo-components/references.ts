import { defineReferences } from 'slidelab'

// Sample references: invented, with no real authors or papers.
export const { Cite, References } = defineReferences(
  [
    { id: 'units', type: 'book', authors: ['Example, A. B.', 'Sample, C.'], year: 2019, title: 'Units and conversions for engineers', publisher: 'Demo Press' },
    { id: 'cells', type: 'article', authors: ['Placeholder, D.'], year: 2021, title: 'Counting energy in small cells', venue: 'Journal of Sample Studies', volume: 12, issue: 3, pages: '45-58' },
    { id: 'sample', type: 'web', authors: ['Demo Lab'], year: 2024, title: 'Sample measurement notes', venue: 'example.org', url: 'https://example.org/notes' },
  ],
  { style: 'apa', slide: 'references' },
)
