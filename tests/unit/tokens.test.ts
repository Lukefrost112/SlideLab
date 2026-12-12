import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { defineDeck, defineSlide, THEME_NAMES } from '../../src/core/define.ts'

const css = readFileSync(resolve(process.cwd(), 'src/theme.css'), 'utf8')
const ROLES = ['bg', 'surface', 'fg', 'muted', 'line', 'grid', 'accent', 'accent-2', 'positive', 'warning', 'danger', 'on-accent', 'wash']

/** Colour roles of one theme and tone, read from theme.css. The default tone of a theme is declared next to the theme itself. */
function roles(theme: string, tone: string): Record<string, string> {
  const re = new RegExp(`:where\\(\\.stage\\[data-theme='${theme}'\\](?:, \\.stage\\[data-theme='${theme}'\\] \\[data-tone='(\\w+)'\\])?(?: \\[data-tone='(\\w+)'\\])?\\) \\{([^}]*)\\}`, 'g')
  for (const m of css.matchAll(re)) {
    if ((m[1] ?? m[2]) !== tone) continue
    const out: Record<string, string> = {}
    for (const d of m[3]!.matchAll(/--color-([\w-]+): (#[0-9a-f]{6});/gi)) out[d[1]!] = d[2]!
    if (Object.keys(out).length) return out
  }
  return {}
}
const lum = (h: string) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!
}
const contrast = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)

describe('theme tokens', () => {
  for (const theme of THEME_NAMES) {
    for (const tone of ['light', 'dark', 'accent']) {
      it(`${theme}/${tone}: every role is defined`, () => {
        const r = roles(theme, tone)
        for (const role of ROLES) expect(r[role], `--color-${role}`).toMatch(/^#[0-9a-f]{6}$/i)
      })
      it(`${theme}/${tone}: text roles reach 4.5:1 on the background`, () => {
        const r = roles(theme, tone)
        expect(contrast(r.fg!, r.bg!)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(r.muted!, r.bg!)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(r.fg!, r.surface!)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(r['on-accent']!, r.accent!)).toBeGreaterThanOrEqual(4.5)
      })
    }
    it(`${theme}: accent text reaches 4.5:1 on its default tone`, () => {
      const tones = css.includes(`data-theme='${theme}'`) ? ['light', 'dark'].map((t) => roles(theme, t)).filter((r) => r.bg) : []
      for (const r of tones) expect(contrast(r.accent!, r.bg!)).toBeGreaterThanOrEqual(4.5)
    })
  }
})

describe('define', () => {
  it('names the allowed themes when one is wrong', () => {
    expect(() => defineDeck({ title: 't', theme: 'neon' as never })).toThrow(/signal, instrument, poster/)
    expect(defineDeck({ title: 't', theme: 'poster' }).theme).toBe('poster')
  })
  it('names the allowed tones for a slide master', () => {
    expect(() => defineSlide({ title: 's', master: { tone: 'pink' as never }, component: () => null as never })).toThrow(/light, dark, accent/)
    expect(() => defineSlide({ title: 's', master: false, component: () => null as never })).not.toThrow()
  })
})
