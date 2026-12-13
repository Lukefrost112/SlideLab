import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadDecks } from '../../src/core/load.ts'
import { StepProvider } from '../../src/core/steps.ts'
import { PreviewContext } from '../../src/core/preview.ts'
import { sceneView, StillsContext, stillName, stillOwner, stillsForSlide } from '../../src/core/stills.ts'
import type { SlideStills } from '../../src/core/stills.ts'
import { Scene } from '../../src/three/Scene.tsx'
import { StandIn } from '../../src/three/StandIn.tsx'
import { isNoWebglError, probeWebgl } from '../../src/three/webgl.ts'
import { stale } from '../../lab/stills.ts'
import { labPlugin, stillFiles } from '../../lab/vite-plugin.ts'
import type { DeckListing } from '../../src/core/types.ts'

// Still pictures of 3D scenes: names, which view a scene gets, what a build may hold, and the stand-in itself.

describe('names', () => {
  it('is <slide>.<step>', () => expect(stillName('pack', 'exploded')).toBe('pack.exploded'))

  it('finds the slide a file belongs to, the longest id first, and nothing for strangers', () => {
    expect(stillOwner('pack.exploded.webp', ['pack', 'cell'])).toBe('pack')
    expect(stillOwner('a.b.step.webp', ['a', 'a.b'])).toBe('a.b')
    expect(stillOwner('gone.step.webp', ['pack'])).toBeNull()
    expect(stillOwner('pack.webp', ['pack'])).toBeNull() // no step
    expect(stillOwner('pack.step.png', ['pack'])).toBeNull()
  })

  it('looks pictures up by exact name for each step, also for a step id with a dot', async () => {
    const deck = {
      'pack.exploded': async () => ({ default: '/p/exploded.webp' }),
      'pack.v1.2': async () => ({ default: '/p/v12.webp' }),
      'pack.broken': async () => { throw new Error('404') },
      'cell.whole': async () => ({ default: '/p/cell.webp' }),
    }
    const s = stillsForSlide(deck, 'pack', ['assembled', 'exploded', 'v1.2', 'broken'])
    expect(Object.keys(s).sort()).toEqual(['broken', 'exploded', 'v1.2'])
    expect(await s.exploded!()).toBe('/p/exploded.webp')
    expect(await s['v1.2']!()).toBe('/p/v12.webp')
    expect(await s.broken!()).toBeNull() // a picture that cannot be had is no picture, not an error
    expect(stillsForSlide(undefined, 'pack', ['a'])).toEqual({})
  })

  it('gives every slide its own pictures when the registry is loaded', async () => {
    const mod = (def: object) => async () => ({ default: def })
    const [deck] = await loadDecks([{
      id: 'd', file: 'd/deck.ts', absFile: '/d/deck.ts', root: 'r', rootPath: '/r', load: mod({ title: 'D' }),
      stills: { 'one.a': async () => ({ default: '/x/one-a.webp' }), 'two.a': async () => ({ default: '/x/two-a.webp' }) },
      slides: [
        { id: 'one', file: 'd/one.tsx', absFile: '/d/one.tsx', load: mod({ title: 'One', steps: ['a', 'b'], component: () => null }) },
        { id: 'two', file: 'd/two.tsx', absFile: '/d/two.tsx', load: mod({ title: 'Two', component: () => null }) },
      ],
    }])
    expect(Object.keys(deck!.slides[0]!.stills!)).toEqual(['a'])
    expect(Object.keys(deck!.slides[1]!.stills!)).toEqual([]) // 'main' has no picture of its own
  })
})

describe('which view a scene gets', () => {
  const view = (o: Partial<Parameters<typeof sceneView>[0]>) => sceneView({ manual: false, webgl: true, failed: false, lost: false, ...o })

  it('is the live model when WebGL works', () => expect(view({})).toEqual({ canvas: true, picture: false, labels: true }))
  it('is the picture, without labels, when there is no WebGL or the canvas could not be made', () => {
    expect(view({ webgl: false })).toEqual({ canvas: false, picture: true, labels: false })
    expect(view({ failed: true })).toEqual({ canvas: false, picture: true, labels: false })
  })
  it('is the picture over the canvas while the context is lost, and goes when it is back', () => {
    expect(view({ lost: true })).toEqual({ canvas: true, picture: true, labels: false })
    expect(view({ lost: false }).picture).toBe(false)
  })
  it('is never the picture on the lab clock: inspect, export, video and stills must fail without WebGL', () => {
    for (const o of [{ webgl: false }, { failed: true }, { lost: true }, { webgl: false, failed: true, lost: true }]) {
      expect(view({ manual: true, ...o })).toEqual({ canvas: true, picture: false, labels: true })
    }
  })
})

describe('is WebGL there', () => {
  const canvas = (gl: unknown) => () => ({ getContext: (k: string) => (k === 'webgl2' ? gl : null) })
  it('says no when there is no context, when asking throws, and for WebGL 1 only', () => {
    expect(probeWebgl(canvas(null))).toBe(false)
    expect(probeWebgl(() => { throw new Error('no canvas') })).toBe(false)
    expect(probeWebgl(() => ({ getContext: (k: string) => (k === 'webgl' ? {} : null) }))).toBe(false)
  })
  it('says yes, and gives the context back so that the probe does not use one up', () => {
    let lost = 0
    expect(probeWebgl(canvas({ getExtension: (n: string) => (n === 'WEBGL_lose_context' ? { loseContext: () => lost++ } : null) }))).toBe(true)
    expect(lost).toBe(1)
    expect(probeWebgl(canvas({}))).toBe(true)
  })
  it('knows three\'s error for it and no other', () => {
    expect(isNoWebglError(new Error('THREE.WebGLRenderer: Error creating WebGL context.'))).toBe(true)
    expect(isNoWebglError(new Error('Unknown part "lid". Parts: tray'))).toBe(false)
    expect(isNoWebglError(new Error('Shader did not compile'))).toBe(false)
  })
})

// ---- what a build may hold ----

describe('the pictures a build may hold', () => {
  const was = process.env.SLIDELAB_DECKS
  let root: string
  const file = (rel: string, text = '') => { mkdirSync(join(root, 'sdeck', rel, '..'), { recursive: true }); writeFileSync(join(root, 'sdeck', rel), text) }

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'slidelab-stills-'))
    file('deck.ts', "import { defineDeck } from 'slidelab'\nexport default defineDeck({ title: 'S' })\n")
    file('slides/010-zopen.tsx', "export default 1\n")
    file('slides/020-zsecret.tsx', "import names from '../names.private.json'\nexport default 1\n")
    file('slides/030-zdots.tsx', "export default 1\n")
    for (const f of ['zopen.a', 'zopen.b', 'zsecret.a', 'zsecret.b', 'zgone.a', 'zdots.v1.2']) file(`stills/${f}.webp`, 'RIFF')
    file('stills/zopen.notes.txt', 'not a picture')
    file('stills/zopen.png', 'not a still')
    process.env.SLIDELAB_DECKS = root
  })
  afterAll(() => {
    if (was === undefined) delete process.env.SLIDELAB_DECKS
    else process.env.SLIDELAB_DECKS = was
    rmSync(root, { recursive: true, force: true })
  })

  /** The registry the plugin makes, for a dev server or for a kind of build. */
  async function registry(command: 'serve' | 'build', mode = 'production', withPrivate = false): Promise<string> {
    const plugin = labPlugin({ only: ['sdeck'], withPrivate }) as unknown as { config(c: object, e: object): void; load(id: string): Promise<string> }
    plugin.config({}, { command, mode })
    return plugin.load.call({}, '\0virtual:slidelab-decks')
  }
  const listed = (code: string) => [...code.matchAll(/"((?:zopen|zsecret|zdots|zgone)\.[^"]+)": \(\) => import/g)].map((m) => m[1]!).sort()

  it('lists the pictures of the slides, in dev, for a deck that is not in this folder', async () => {
    const code = await registry('serve')
    expect(listed(code)).toEqual(['zdots.v1.2', 'zopen.a', 'zopen.b', 'zsecret.a', 'zsecret.b'])
    expect(code).toContain(`import(${JSON.stringify(`${join(root, 'sdeck/stills/zopen.a.webp')}?url`)})`) // imported when a page asks, never at load
  })

  it('leaves out the pictures of a slide that reads a private file in every build, and a picture of nothing', async () => {
    const plain = listed(await registry('build'))
    expect(plain).toEqual(['zdots.v1.2', 'zopen.a', 'zopen.b'])
    expect(listed(await registry('build', 'production', true))).toEqual(plain) // `lab present` holds the private data, but not a picture of it
    const review = await registry('build', 'review')
    expect(listed(review)).toEqual(plain)
    expect(review).not.toContain('zsecret') // the slide itself is gone from the review copy too
  })

  it('names a deck\'s pictures by file, and takes a longer slide id over a shorter one', () => {
    const deck = { id: 'x', dir: join(root, 'sdeck'), slides: [join(root, 'sdeck/slides/010-zopen.tsx'), join(root, 'sdeck/slides/030-zdots.tsx')] } as never
    expect([...stillFiles(deck, false).keys()].sort()).toEqual(['zdots.v1.2', 'zopen.a', 'zopen.b'])
  })

  it('removes what no longer belongs to a slide, and only what it was asked about', () => {
    const dir = join(root, 'sdeck/stills')
    const deck = { id: 'sdeck', slides: [{ id: 'zopen', absFile: join(root, 'sdeck/slides/010-zopen.tsx') }, { id: 'zsecret', absFile: join(root, 'sdeck/slides/020-zsecret.tsx') }, { id: 'zdots', absFile: join(root, 'sdeck/slides/030-zdots.tsx') }] } as unknown as DeckListing
    // zopen was done again and now has only step a; zsecret is private and is left alone; zdots was not asked for; zgone has no slide.
    expect(stale(dir, deck, ['zopen', 'zsecret'], new Set(['zopen.a.webp']), false)).toEqual(['zopen.b.webp'])
    expect(stale(dir, deck, ['zopen', 'zsecret', 'zdots'], new Set(['zopen.a.webp', 'zdots.v1.2.webp']), true)).toEqual(['zgone.a.webp', 'zopen.b.webp'])
  })
})

// ---- the stand-in on the page ----

describe('the stand-in', () => {
  const g = globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  const loaded = (url: string | null): SlideStills[string] => async () => url
  const mount = async (index: number, stills: SlideStills | null, scenesBefore = 0) => {
    const host = document.createElement('div')
    host.className = 'slide'
    for (let i = 0; i < scenesBefore; i++) host.append(Object.assign(document.createElement('div'), { id: `before${i}` }), (() => { const d = document.createElement('div'); d.setAttribute('data-lab3d-scene', ''); return d })())
    const mountPoint = document.createElement('div')
    host.append(mountPoint)
    document.body.append(host)
    const root = createRoot(mountPoint)
    const tree = (i: number) => createElement(StepProvider, { steps: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], index: i }, createElement(StillsContext.Provider, { value: stills }, createElement(StandIn, {})))
    await act(async () => root.render(tree(index)))
    return { host, rerender: (i: number) => act(async () => root.render(tree(i))), stop: () => act(async () => root.unmount()) }
  }
  const img = (host: HTMLElement) => host.querySelector('img')?.getAttribute('src') ?? null

  beforeAll(() => {
    g.IS_REACT_ACT_ENVIRONMENT = true
    HTMLImageElement.prototype.decode = () => Promise.resolve() // jsdom does not load pictures
  })
  afterAll(() => { g.IS_REACT_ACT_ENVIRONMENT = false })

  it('shows the picture of the step and changes with it; a step without a picture is an empty area', async () => {
    const m = await mount(0, { a: loaded('/s/a.webp'), c: loaded('/s/c.webp') })
    expect(img(m.host)).toBe('/s/a.webp')
    await m.rerender(1)
    expect(img(m.host)).toBeNull()
    await m.rerender(2)
    expect(img(m.host)).toBe('/s/c.webp')
    expect(m.host.textContent).toBe('') // no panel, no words
    expect(m.host.querySelector('[data-lab3d-standin]')).not.toBeNull()
    await m.stop()
  })

  it('is quiet without any picture, and when a picture cannot be had', async () => {
    for (const stills of [null, {}, { a: loaded(null) }] as (SlideStills | null)[]) {
      const m = await mount(0, stills)
      expect(img(m.host)).toBeNull()
      expect(m.host.textContent).toBe('')
      expect(m.host.querySelector('[role="alert"], [data-lab-error]')).toBeNull()
      await m.stop()
    }
  })

  it('gives pictures to the first scene of a slide only', async () => {
    const m = await mount(0, { a: loaded('/s/a.webp') }, 1)
    expect(img(m.host)).toBeNull()
    await m.stop()
  })

  it('renders pre-rendered WebP stills inside PreviewContext without creating a WebGL canvas', async () => {
    const host = document.createElement('div')
    host.className = 'slide'
    const mountPoint = document.createElement('div')
    host.append(mountPoint)
    document.body.append(host)
    const root = createRoot(mountPoint)
    const tree = (index: number, stills: SlideStills | null) =>
      createElement(
        PreviewContext.Provider,
        { value: true },
        createElement(
          StepProvider,
          { steps: [{ id: 'a' }, { id: 'b' }], index },
          createElement(StillsContext.Provider, { value: stills }, createElement(Scene, { children: null })),
        ),
      )

    await act(async () => root.render(tree(0, { a: loaded('/s/a.webp') })))
    expect(host.querySelector('canvas')).toBeNull()
    expect(host.querySelector('[data-lab3d-preview]')).not.toBeNull()
    expect(img(host)).toBe('/s/a.webp')

    await act(async () => root.render(tree(1, { a: loaded('/s/a.webp') })))
    expect(img(host)).toBeNull()
    await act(async () => root.unmount())
  })
})
