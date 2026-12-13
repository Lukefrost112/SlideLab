import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { LIST } from '../../decks/tour/components/list.ts'

it('the tour: slide files are in the order of the list, so the numbers on the contents page are the numbers on the slides', () => {
  const files = readdirSync('decks/tour/slides').sort().slice(2) // after the two contents pages
  expect(files.map((f) => f.replace(/^\d+-|\.tsx$/g, ''))).toEqual(LIST.map((x) => x.id))
  files.forEach((f, i) => expect(readFileSync(`decks/tour/slides/${f}`, 'utf8')).toContain(`stop('${LIST[i]!.id}'`))
})

it('the tour: every id is used once and every piece comes from its own slide', () => {
  const ids = LIST.map((x) => x.id)
  expect(new Set(ids).size).toBe(ids.length)
  const sources = readdirSync('decks/tour/slides').sort().slice(2).map((f) => /from '(\.\.\/\.\.\/.*?)'/.exec(readFileSync(`decks/tour/slides/${f}`, 'utf8'))?.[1])
  expect(new Set(sources).size).toBe(sources.length)
})
