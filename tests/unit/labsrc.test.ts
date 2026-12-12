import { describe, expect, it } from 'vitest'
import { addLabsrc } from '../../lab/labsrc.ts'

const tag = (code: string) => addLabsrc(code, 'x.tsx', 'decks/d/x.tsx')?.code

describe('labsrc transform', () => {
  it('tags every element with file:line:col', () => {
    const out = tag('export const A = () => (\n  <div>\n    <Foo x={1} />\n  </div>\n)')!
    expect(out).toContain('<div labsrc="decks/d/x.tsx:2:3">')
    expect(out).toContain('<Foo labsrc="decks/d/x.tsx:3:5" x={1} />')
  })

  it('skips fragments, which React would complain about', () => {
    const out = tag('const A = () => <><b>x</b></>\nconst B = () => <Fragment><i/></Fragment>')!
    expect(out).toContain('<>')
    expect(out).not.toContain('<Fragment labsrc')
    expect(out).toContain('<b labsrc=')
  })

  it('keeps positions right after non-ASCII text and astral characters', () => {
    const out = tag("const s = 'é—ü 日本 😀'\nconst A = () => <p>hi</p>")!
    expect(out).toContain('<p labsrc="decks/d/x.tsx:2:17">')
    expect(out).toContain("'é—ü 日本 😀'")
  })

  it('puts the tag after generic arguments', () => {
    expect(tag('const A = () => <List<string> items={[]} />')).toContain('<List<string> labsrc=')
  })

  it('does not tag twice, and leaves files without JSX alone', () => {
    expect(tag('const A = () => <p labsrc="here">x</p>')).toBeUndefined()
    expect(tag('export const n = 1')).toBeUndefined()
  })

  it('leaves syntax errors for the real compiler to report', () => {
    expect(tag('const A = () => <div>')).toBeUndefined()
  })

  it('produces a source map', () => {
    const r = addLabsrc('const A = () => <p>x</p>', 'x.tsx', 'p')!
    expect(r.map.sources).toEqual(['x.tsx'])
    expect(r.map.mappings.length).toBeGreaterThan(0)
  })
})
