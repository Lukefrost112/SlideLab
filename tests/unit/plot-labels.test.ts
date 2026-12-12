import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { Line, Plot, Rule } from '../../src/components/chart/Plot.tsx'
import { normalizeSteps } from '../../src/core/define.ts'
import { StepProvider } from '../../src/core/steps.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// Direct labels at the end of two lines that end almost at the same height must be pushed apart, also when a Rule
// (which is not a series) comes before the lines among the children of the Plot.
describe('Plot direct labels', () => {
  it('keep their distance when a Rule comes before the lines', () => {
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    const steps = normalizeSteps(['a'])
    const a: [number, number][] = [[0, 20], [10, 60.0]]
    const b: [number, number][] = [[0, 20], [10, 61.0]]
    act(() =>
      root.render(
        createElement(
          StepProvider,
          { steps, index: 0 },
          createElement(
            Plot,
            { width: 1000, height: 600, x: { domain: [0, 10] }, y: { domain: [0, 100] } },
            createElement(Rule, { y: 45, color: 'danger' }),
            createElement(Line, { data: a, label: 'First' }),
            createElement(Line, { data: b, label: 'Second' }),
          ),
        ),
      ),
    )
    const ys = [...host.querySelectorAll('text.sl-direct')].map((t) => Number(t.getAttribute('y')))
    expect(ys).toHaveLength(2)
    expect(Math.abs(ys[0]! - ys[1]!)).toBeGreaterThanOrEqual(41.9)
    act(() => root.unmount())
    host.remove()
  })
})
