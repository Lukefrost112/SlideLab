import { expect, it } from 'vitest'
import { publicState } from '../../lab/review-cli.ts'

const answer = (status: number) => (async () => new Response('', { status })) as unknown as typeof fetch

it('says whether the public link really answers, not only whether the tunnel program runs', async () => {
  expect(await publicState('https://x.example', answer(401))).toMatch(/answers/)
  expect(await publicState('https://x.example', answer(200))).toMatch(/the link answers/)
  expect(await publicState('https://x.example', answer(530))).toMatch(/DEAD \(530\)/)
  expect(await publicState('https://x.example', (async () => { throw new Error('no such host') }) as unknown as typeof fetch)).toMatch(/DOES NOT ANSWER/)
})
