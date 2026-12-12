import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { slideIdFromFile } from '../src/core/paths.ts'
import { LabError } from './errors.ts'
import { deckRoots, repoRoot, scanDecks } from './roots.ts'
import type { Spec } from './spec.ts'

// A claim is a small file saying "this agent is working on this slide". It is a courtesy, not a lock.

const dir = resolve(repoRoot, '.lab/claims')

export interface Claim { agent: string; since: string; deck: string; slide: string }

const fileFor = (deck: string, slide: string) => resolve(dir, `${deck}__${slide}.json`)

export function readClaim(deck: string, slide: string): Claim | null {
  const f = fileFor(deck, slide)
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as Claim) : null
}

/** Find a slide from file names alone, so claiming needs no server. */
export function findOnDisk(spec: Spec): { deck: string; slide: string } {
  const hits = scanDecks(deckRoots())
    .filter((d) => !spec.deck || d.id === spec.deck)
    .flatMap((d) => d.slides.filter((f) => slideIdFromFile(f) === spec.slide).map(() => ({ deck: d.id, slide: spec.slide })))
  if (hits.length === 0) throw new LabError(`No slide "${spec.slide}"${spec.deck ? ` in deck ${spec.deck}` : ''}. See: npx lab list`)
  if (hits.length > 1) throw new LabError(`"${spec.slide}" is in several decks (${hits.map((h) => h.deck).join(', ')}). Say which: <deck>/${spec.slide}`)
  return hits[0]!
}

export function claim(spec: Spec, agent: string): string {
  const { deck, slide } = findOnDisk(spec)
  const held = readClaim(deck, slide)
  if (held && held.agent !== agent) {
    throw new LabError(`${deck}/${slide} is claimed by ${held.agent} since ${held.since}. Work on another slide, or ask them to release it.`)
  }
  mkdirSync(dir, { recursive: true })
  const mine: Claim = { agent, since: held?.since ?? new Date().toISOString(), deck, slide }
  writeFileSync(fileFor(deck, slide), JSON.stringify(mine, null, 2))
  return `${agent} claimed ${deck}/${slide}`
}

export function release(spec: Spec, agent: string): string {
  const { deck, slide } = findOnDisk(spec)
  const held = readClaim(deck, slide)
  if (!held) return `${deck}/${slide} was not claimed`
  rmSync(fileFor(deck, slide))
  return held.agent === agent ? `released ${deck}/${slide}` : `released ${deck}/${slide} (it was ${held.agent}'s)`
}
