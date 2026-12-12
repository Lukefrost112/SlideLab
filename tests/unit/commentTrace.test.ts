import { beforeEach, describe, expect, it } from 'vitest'
import { registerScene } from '../../src/core/scenes.ts'
import { clearDraft, loadDraft, saveDraft } from '../../src/shell/comments/draft.ts'
import type { Draft } from '../../src/shell/comments/draft.ts'
import { chooseSrc, labelFor, partAt } from '../../src/shell/comments/trace.ts'

const SLIDE = 'decks/ev/slides/030-cycle.tsx'

describe('which line to send an agent to', () => {
  it('an element written in the slide: its own line, nothing more', () => {
    expect(chooseSrc(`${SLIDE}:14:7`, [`${SLIDE}:10:3`], SLIDE)).toEqual({ src: `${SLIDE}:14:7` })
  })
  it('inside a library component: the slide line that uses it, and the component line too', () => {
    expect(chooseSrc('src/components/text.tsx:41:9', ['src/components/text.tsx:60:5', `${SLIDE}:22:5`], SLIDE)).toEqual({ src: `${SLIDE}:22:5`, own: 'src/components/text.tsx:41:9' })
  })
  it('inside a deck component: the nearest use in the slide file', () => {
    expect(chooseSrc('decks/ev/components/Badge.tsx:5:5', [`${SLIDE}:30:1`, `${SLIDE}:9:1`], SLIDE)).toEqual({ src: `${SLIDE}:30:1`, own: 'decks/ev/components/Badge.tsx:5:5' })
  })
  it('no tag at all still names the slide file', () => {
    expect(chooseSrc(null, [], SLIDE)).toEqual({ src: `${SLIDE}:1:1` })
  })
  it('a file whose name only starts like the slide file is not the slide file', () => {
    expect(chooseSrc('x:1:1', [`${SLIDE}.bak:3:1`], SLIDE).src).toBe('x:1:1')
  })
})

describe('what the picker calls things', () => {
  const base = { slideFile: SLIDE, tag: 'p' }
  it('a component the slide uses', () => {
    expect(labelFor({ ...base, via: [`Frame@${SLIDE}:5:3`, `Stat@${SLIDE}:22:5`, 'Text@src/components/text.tsx:9:1'], own: 'src/components/text.tsx:30:5' })).toBe('Stat in 030-cycle')
  })
  it('a plain element names its tag and words', () => {
    expect(labelFor({ ...base, via: [`Frame@${SLIDE}:5:3`], own: `${SLIDE}:14:7`, text: 'Cooling needs a plan' })).toBe('<p> "Cooling needs a plan" in 030-cycle')
  })
  it('long words are cut', () => {
    expect(labelFor({ ...base, via: [], text: 'x'.repeat(60) })).toContain('…"')
  })
  it('a 3D part', () => {
    expect(labelFor({ ...base, via: [], part: 'left-box' })).toBe('part "left-box" in 030-cycle')
  })
})

describe('the part of a 3D scene under a point', () => {
  const scene = (parts: { name: string; visible: boolean; box: { x: number; y: number; w: number; h: number } | null }[], extra: object = {}) =>
    registerScene(() => ({ src: 's', box: { x: 0, y: 0, w: 1920, h: 1080 }, camera: { position: [0, 0, 5], fov: 45 }, parts: parts.map((p) => ({ ...p, position: [0, 0, 0] })), ...extra }))
  it('the smallest visible part that holds the point', () => {
    const off = scene([
      { name: 'pack', visible: true, box: { x: 100, y: 100, w: 800, h: 600 } },
      { name: 'cell', visible: true, box: { x: 200, y: 200, w: 100, h: 100 } },
      { name: 'ghost', visible: false, box: { x: 220, y: 220, w: 20, h: 20 } },
    ])
    expect(partAt(230, 230)?.name).toBe('cell')
    expect(partAt(500, 500)?.name).toBe('pack')
    expect(partAt(1500, 900)).toBeNull()
    off()
  })
  it('a scene that can say which part a ray hits is believed over the boxes', () => {
    const off = scene([{ name: 'pack', visible: true, box: { x: 0, y: 0, w: 800, h: 600 } }, { name: 'cell', visible: true, box: { x: 10, y: 10, w: 50, h: 50 } }], { pick: () => 'pack' })
    expect(partAt(20, 20)?.name).toBe('pack')
    off()
  })
})

describe('the draft kept in the browser', () => {
  const draft: Draft = { deck: 'ev', slide: 'cycle', step: 'main', text: 'half', target: { src: 'a:1:1', via: [], box: { x: 0, y: 0, w: 1, h: 1 }, label: 'x' }, point: { x: 1, y: 2 }, savedAt: 1 }
  beforeEach(() => localStorage.clear())
  it('is saved, found again and cleared', () => {
    saveDraft(draft)
    expect(loadDraft('ev')?.text).toBe('half')
    clearDraft('ev')
    expect(loadDraft('ev')).toBeNull()
  })
  it('belongs to its deck', () => {
    saveDraft(draft)
    expect(loadDraft('other')).toBeNull()
  })
  it('broken storage is no draft, not a crash', () => {
    localStorage.setItem('slidelab.comment-draft.ev', '{oops')
    expect(loadDraft('ev')).toBeNull()
  })
})
