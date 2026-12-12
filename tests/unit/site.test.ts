import { flag, parseArgs } from '../../lab/args.ts'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LabError } from '../../lab/errors.ts'
import { addNoindex, checkOutDir, deckUrl, FONT_FILES, HERO, injectConfig, resolveSiteDecks, siteConfig } from '../../lab/site.ts'
import { repoRoot } from '../../lab/roots.ts'

describe('which decks the website builds', () => {
  const all = ['broken', 'demo-components', 'demo-effects', 'stage1']

  it('takes the showcase when it exists, then the two demos', () => {
    expect(resolveSiteDecks(undefined, [...all, 'showcase'])).toEqual(['showcase', 'demo-components', 'demo-effects'])
  })

  it('leaves the showcase out when there is none', () => {
    expect(resolveSiteDecks(undefined, all)).toEqual(['demo-components', 'demo-effects'])
  })

  it('takes a requested list as it is, without duplicates', () => {
    expect(resolveSiteDecks(['demo-effects', 'stage1', 'demo-effects'], all)).toEqual(['demo-effects', 'stage1'])
  })

  it('names a deck that does not exist', () => {
    expect(() => resolveSiteDecks(['nope', 'demo-effects'], all)).toThrow(/No deck nope/)
  })

  it('needs the deck that runs live in the page', () => {
    expect(() => resolveSiteDecks(['stage1'], all)).toThrow(LabError)
    expect(() => resolveSiteDecks(undefined, ['demo-components'])).toThrow(/does not exist/)
    expect(resolveSiteDecks(['stage1', 'x'], ['stage1', 'x'], 'x')).toEqual(['stage1', 'x'])
  })
})

describe('addresses in the page', () => {
  it('are relative, so the site works from any sub-path', () => {
    expect(deckUrl('demo-effects')).toBe('demo/#/demo-effects')
    expect(deckUrl('demo-effects', 'title')).toBe('demo/#/demo-effects/title')
    expect(deckUrl('d', 's', 'two')).toBe('demo/#/d/s/two')
    for (const u of [deckUrl('a b', 'c/d'), siteConfig(['demo-effects'], ['demo-effects']).pdfs[0]!.href]) expect(u.startsWith('/')).toBe(false)
  })

  it('escape what would break a path', () => {
    expect(deckUrl('a b', 'c/d')).toBe('demo/#/a%20b/c%2Fd')
  })

  it('show a PDF link only for built decks that have a PDF', () => {
    const c = siteConfig(['demo-components', 'demo-effects'], ['demo-effects', 'not-built'])
    expect(c.pdfs).toEqual([{ deck: 'demo-effects', href: 'exports/demo-effects.pdf' }])
    expect(siteConfig(['demo-effects'], []).pdfs).toEqual([])
  })

  it('open the live deck on the hero slide', () => {
    expect(siteConfig([HERO.deck], []).hero.url).toBe(`demo/#/${HERO.deck}/${HERO.slide}`)
  })
})

describe('the landing page file', () => {
  const html = readFileSync(join(repoRoot, 'site', 'index.html'), 'utf8')

  it('takes the configuration and the hero address', () => {
    const out = injectConfig(html, siteConfig(['demo-effects'], []))
    expect(out).not.toContain('__SITE_CONFIG__')
    expect(out).not.toContain('__HERO_URL__')
    expect(out).toContain(`href="demo/#/${HERO.deck}/${HERO.slide}"`)
  })

  it('cannot be broken out of by a deck name', () => {
    const out = injectConfig('<script>__SITE_CONFIG__</script>', siteConfig(['</script><b>'], []))
    expect(out.match(/<\/script>/g)).toHaveLength(1)
  })

  it('is marked noindex', () => {
    expect(html).toMatch(/<meta name="robots" content="noindex"/)
  })

  it('has no address that starts at the root of the server', () => {
    expect(html).not.toMatch(/(?:src|href)="\/(?!\/)/)
    expect(readFileSync(join(repoRoot, 'site', 'site.css'), 'utf8')).not.toMatch(/url\(["']?\//)
  })

  it('uses only font files that the build copies from @fontsource', () => {
    const css = readFileSync(join(repoRoot, 'site', 'site.css'), 'utf8')
    const used = [...css.matchAll(/url\(fonts\/([^)]+)\)/g)].map((m) => m[1])
    expect(used.length).toBeGreaterThan(0)
    expect(used.sort()).toEqual(FONT_FILES.map(([, f]) => f).sort())
    for (const [pkg, file] of FONT_FILES) expect(existsSync(join(repoRoot, 'node_modules', '@fontsource', pkg, 'files', file))).toBe(true)
  })
})

describe('noindex', () => {
  it('is added to a page that lacks it', () => {
    const out = addNoindex('<!doctype html><html><head>\n<title>x</title></head></html>')
    expect(out).toMatch(/<head>\s*<meta name="robots" content="noindex">/)
  })

  it('is not added twice', () => {
    const page = '<html><head><meta name="robots" content="noindex"></head></html>'
    expect(addNoindex(page)).toBe(page)
  })

  it('refuses a page without a head', () => {
    expect(() => addNoindex('<p>hi</p>')).toThrow(LabError)
  })
})

describe('the output folder', () => {
  const root = '/work/slidelab'
  const home = '/home/me'

  it('accepts a folder inside dist or elsewhere', () => {
    expect(checkOutDir('/work/slidelab/dist/site', root, home)).toBe('/work/slidelab/dist/site')
    expect(checkOutDir('/tmp/site', root, home)).toBe('/tmp/site')
  })

  it('refuses the repository, its parents, the home folder and the source', () => {
    for (const bad of ['/', '/work', '/work/slidelab', '/home/me', '/work/slidelab/site', '/work/slidelab/decks/x', '/work/slidelab/src']) {
      expect(() => checkOutDir(bad, root, home), bad).toThrow(/Refusing/)
    }
  })
})

describe('lab site --decks', () => {
  it('reads the deck list as a value', () => {
    expect(flag(parseArgs(['site', '--decks', 'a,b']), 'decks')).toBe('a,b')
  })
})
