import { beforeEach, describe, expect, it } from 'vitest'
import { hitStrokes, inkKey, InkStore, loadInk, saveInk } from '../../src/shell/present/ink.ts'
import type { InkMsg, Stroke } from '../../src/shell/present/ink.ts'
import { findSlides, formatElapsed, freshTimer, MAX_GAP, pace, pauseTimer, startTimer, tick } from '../../src/shell/present/timer.ts'

const stroke = (id: string, pts: number[] = [0, 0, 0.5, 100, 0, 0.5]): Stroke => ({ id, tool: 'pen', color: '#000', width: 7, pts })

describe('pen strokes', () => {
  it('belong to the slide and step they were drawn on', () => {
    const s = new InkStore()
    s.apply({ t: 'add', key: inkKey('d', 'a', 'one'), strokes: [stroke('s1')] })
    expect(s.get('d/a/one')).toHaveLength(1)
    expect(s.get('d/a/two')).toHaveLength(0)
    expect(s.get('d/b/one')).toHaveLength(0)
  })
  it('applying the same change twice (two windows, a reload) changes nothing the second time', () => {
    const s = new InkStore()
    expect(s.apply({ t: 'add', key: 'k', strokes: [stroke('s1')] })).toBe(true)
    expect(s.apply({ t: 'add', key: 'k', strokes: [stroke('s1')] })).toBe(false)
    expect(s.get('k')).toHaveLength(1)
    expect(s.apply({ t: 'remove', key: 'k', ids: ['s1'] })).toBe(true)
    expect(s.apply({ t: 'remove', key: 'k', ids: ['s1'] })).toBe(false)
  })
  it('undo takes back the last change, one at a time, newest first', () => {
    const s = new InkStore()
    s.apply({ t: 'add', key: 'k', strokes: [stroke('a')] })
    s.apply({ t: 'add', key: 'k', strokes: [stroke('b')] })
    s.clear('k')
    expect(s.get('k')).toHaveLength(0)
    expect(s.undo()).toMatchObject({ t: 'add', undo: true }) // the clear is undone: both are back
    expect(s.get('k').map((x) => x.id)).toEqual(['a', 'b'])
    s.undo()
    expect(s.get('k').map((x) => x.id)).toEqual(['a'])
    s.undo()
    expect(s.get('k')).toHaveLength(0)
    expect(s.undo()).toBeNull()
  })
  it('an undo sent to another window is not itself something to undo there', () => {
    const a = new InkStore()
    const b = new InkStore()
    const add: InkMsg = { t: 'add', key: 'k', strokes: [stroke('a')] }
    a.apply(add)
    b.apply(add)
    const u = a.undo()!
    b.apply(u)
    expect(b.get('k')).toHaveLength(0)
    expect(b.undo()).toBeNull() // b's own record of the add is already taken back: nothing is undone twice
    expect(b.get('k')).toHaveLength(0)
  })
  it('clear on an empty step is nothing to send', () => expect(new InkStore().clear('k')).toBeNull())
  it('the eraser takes a stroke it touches and leaves the others', () => {
    const near = stroke('near', [0, 0, 0.5, 200, 0, 0.5])
    const far = stroke('far', [0, 300, 0.5, 200, 300, 0.5])
    expect(hitStrokes([near, far], 100, 10, 20)).toEqual(['near'])
    expect(hitStrokes([near, far], 100, 150, 20)).toEqual([])
    expect(hitStrokes([stroke('dot', [50, 50, 0.5])], 55, 50, 5)).toEqual(['dot'])
  })
  it('are kept in the browser per deck and survive a reload', () => {
    localStorage.clear()
    const saved: Record<string, Stroke[]> = {}
    const s = new InkStore((k, v) => {
      saved[k] = v
      saveInk('deck', saved)
    })
    s.apply({ t: 'add', key: 'k', strokes: [stroke('a')] })
    expect(loadInk('deck').k).toHaveLength(1)
    s.clear('k')
    expect(localStorage.getItem('slidelab.ink.deck')).toBeNull() // nothing left: nothing kept
  })
  beforeEach(() => localStorage.clear())
  it('broken storage is no strokes, not a crash', () => {
    localStorage.setItem('slidelab.ink.deck', '[[')
    expect(loadInk('deck')).toEqual({})
  })
})

describe('the presenter clock', () => {
  it('formats minutes and hours', () => {
    expect(formatElapsed(65_000)).toBe('01:05')
    expect(formatElapsed(3_725_000)).toBe('1:02:05')
    expect(formatElapsed(-5)).toBe('00:00')
  })
  it('counts only while running, and per slide', () => {
    let t = startTimer(freshTimer(), 1000)
    t = tick(t, 2000, 'a')
    t = tick(t, 3000, 'a')
    t = tick(t, 4000, 'b')
    expect(t.carried).toBe(3000)
    expect(t.slideMs).toEqual({ a: 2000, b: 1000 })
    t = pauseTimer(t, 5000, 'b')
    t = tick(t, 9000, 'b')
    expect(t.carried).toBe(4000)
  })
  it('a gap (a sleeping laptop, a crash) is not time on the talk', () => {
    let t = startTimer(freshTimer(), 1)
    t = tick(t, 1001, 'a')
    t = tick(t, 1001 + MAX_GAP + 1, 'a')
    expect(t.carried).toBe(1000)
  })
  it('pace: equal share of the talk per slide, ten seconds either way is on time', () => {
    expect(pace(0, 0, 0, 10).state).toBe('none')
    expect(pace(125_000, 600_000, 1, 10)).toMatchObject({ state: 'on-time' }) // 2 slides of 10 = 120 s due
    expect(pace(250_000, 600_000, 1, 10)).toMatchObject({ state: 'behind', label: '02:10 behind' })
    expect(pace(60_000, 600_000, 1, 10)).toMatchObject({ state: 'ahead', label: '01:00 ahead' })
  })
  it('jump finds a slide by number or by words, best match first', () => {
    const slides = [{ id: 'title', title: 'Pointing at things' }, { id: 'numbers', title: 'Three numbers' }, { id: 'finish', title: 'To remember' }]
    expect(findSlides(slides, '2')).toEqual([1])
    expect(findSlides(slides, '9')).toEqual([])
    expect(findSlides(slides, 'num')).toEqual([1])
    expect(findSlides(slides, 'three')).toEqual([1])
    const more = [{ id: 'a', title: 'The big picture' }, { id: 'b', title: 'Pictures of cells' }, { id: 'c', title: 'Cell picture' }]
    expect(findSlides(more, 'picture')).toEqual([1, 0, 2]) // "Pictures of cells" starts with it; the others only hold it, by position
    expect(findSlides(more, 'pictures')).toEqual([1])
    expect(findSlides(more, 'cell')).toEqual([2, 1]) // "Cell picture" starts with it, "Pictures of cells" only holds it
  })
})
