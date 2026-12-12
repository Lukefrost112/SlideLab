import { describe, expect, it } from 'vitest'
import { BoxGeometry, InstancedMesh, Mesh, MeshBasicMaterial } from 'three'
import { costOf, drawOrder, slices } from '../../src/three/progressive.ts'

const mesh = (o: { transparent?: boolean; renderOrder?: number; geometry?: BoxGeometry } = {}) => {
  const m = new Mesh(o.geometry ?? new BoxGeometry(), new MeshBasicMaterial({ transparent: o.transparent ?? false }))
  m.renderOrder = o.renderOrder ?? 0
  return m
}

describe('drawing a picture in slices', () => {
  it('keeps the order three.js uses: opaque first, then transparent, each by render order, ties as listed', () => {
    const a = mesh(), b = mesh({ transparent: true, renderOrder: 10 }), c = mesh({ renderOrder: 1002 }), d = mesh({ transparent: true, renderOrder: 5 }), e = mesh()
    expect(drawOrder([a, b, c, d, e])).toEqual([a, e, c, d, b])
  })
  it('cuts a list into runs of about the budget, and a thing bigger than the budget goes alone', () => {
    const cost = (n: number) => n
    expect(slices([40, 40, 40, 40, 40], cost, 100)).toEqual([[40, 40], [40, 40], [40]])
    expect(slices([10, 500, 10, 10], cost, 100)).toEqual([[10], [500], [10, 10]])
    expect(slices([], cost, 100)).toEqual([])
    // Nothing is lost or reordered, whatever the budget.
    const items = Array.from({ length: 50 }, (_, i) => (i * 37) % 91)
    for (const budget of [1, 30, 200, 5000]) expect(slices(items, cost, budget).flat()).toEqual(items)
  })
  it('counts an instanced mesh by all its instances', () => {
    const one = mesh()
    const many = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 100)
    expect(costOf(many)).toBeCloseTo((costOf(one) - 40) * 100 + 40)
  })
})
