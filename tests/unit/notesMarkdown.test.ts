import { describe, expect, it } from 'vitest'
import { parseInline, parseNotes } from '../../src/shell/present/notesMarkdown.tsx'

describe('parseNotes', () => {
  it('parses headings, rules, lists, blockquotes, and multi-line paragraphs', () => {
    const md = [
      '# Main heading',
      '## Subheading',
      '### Minor heading',
      '---',
      '- first item',
      '* second item',
      '• third item',
      '',
      '3. step three',
      '4. step four',
      '',
      '> Stage cue line one',
      '> Stage cue line two',
      '',
      'First paragraph line one',
      'First paragraph line two',
    ].join('\n')

    expect(parseNotes(md)).toEqual([
      { type: 'heading', level: 1, text: 'Main heading' },
      { type: 'heading', level: 2, text: 'Subheading' },
      { type: 'heading', level: 3, text: 'Minor heading' },
      { type: 'hr' },
      { type: 'ul', items: ['first item', 'second item', 'third item'] },
      { type: 'ol', start: 3, items: ['step three', 'step four'] },
      { type: 'blockquote', lines: ['Stage cue line one', 'Stage cue line two'] },
      { type: 'paragraph', lines: ['First paragraph line one', 'First paragraph line two'] },
    ])
  })
})

describe('parseInline', () => {
  it('parses bold, italic, code, and strikethrough spans', () => {
    expect(parseInline('Keep **15–35 °C**, *slow ramp*, `useClock()`, ~~old rule~~')).toEqual([
      { type: 'text', value: 'Keep ' },
      { type: 'bold', children: [{ type: 'text', value: '15–35 °C' }] },
      { type: 'text', value: ', ' },
      { type: 'italic', children: [{ type: 'text', value: 'slow ramp' }] },
      { type: 'text', value: ', ' },
      { type: 'code', value: 'useClock()' },
      { type: 'text', value: ', ' },
      { type: 'strike', children: [{ type: 'text', value: 'old rule' }] },
    ])
  })

  it('keeps unmatched markers as literal text and preserves markers inside code', () => {
    expect(parseInline('Unclosed **bold and `*not italic*` stays literal')).toEqual([
      { type: 'text', value: 'Unclosed **bold and ' },
      { type: 'code', value: '*not italic*' },
      { type: 'text', value: ' stays literal' },
    ])
  })
})
