#!/usr/bin/env -S node --disable-warning=ExperimentalWarning
import { resolve } from 'node:path'
import { problemLine } from '../src/core/problems.ts'
import type { DeckListing, SlideReport } from '../src/core/types.ts'
import { flag, numberFlag, parseArgs } from './args.ts'
import type { Args } from './args.ts'
import { claim, readClaim, release } from './claims.ts'
import { LabError } from './errors.ts'
import { buildDecks } from './build.ts'
import { commentsCmd } from './comments-cli.ts'
import { deckRoots, scanDecks } from './roots.ts'
import { newDeck, newSlide } from './scaffold.ts'
import { existingServer, startServer, withServer } from './server.ts'
import { parseSpec } from './spec.ts'

const HELP = `lab: SlideLab command line.  Usage: npx lab <command> [args]

  dev [--port n]               Start the dev server (reused by the other commands).
  list                         Decks, slides and steps, with the root folder of each deck.
  inspect <slide>[@step]       Screenshot + element list + rule check. Step is an id; default is the last step.
        [--all-steps] [--deck d] [--json] [--gpu off]
                               Writes .lab/inspect/<deck>/<slide>@<step>.png and .json. Exit 1 if any error.
  export <deck> [--slides a,b] [--max-mb 10] [--gpu off]
                               PDF at exports/<deck>.pdf. Each page is checked against the screenshot.
  video <deck> [--out file.mp4] [--fps 60] [--size 1080p] [--hold 2.5] [--slides a,b] [--from s[@step]] [--to s[@step]]
                               MP4 of the deck: motion exact, each step held, sound from decks/<deck>/audio/. Needs ffmpeg.
  stills <deck> [--slides a,b] [--quality 82] [--gpu off]
                               The 3D picture of every step, as decks/<deck>/stills/<slide>.<step>.webp: what a browser without WebGL
                               shows in place of the model (lab review, a weak laptop). Needs WebGL itself. Guide: docs/three.md
  present <deck> [--lan] [--port n]
                               Show the deck from a small server of its own: a tablet or phone can pair and steer it, draw, use the laser.
                               Loopback only unless --lan. Never the dev server.
  review start <deck> [--tunnel] [--port n] [--hours 12] [--new-password]
                               The deck behind a password, for comments from another computer; edits show by themselves. This computer only unless --tunnel.
  review stop | status         Switch it off, or see what it is doing. Guide: docs/review.md
  build <deck...> [--out dir]  Static site with only those decks, relative paths (default dist/<deck>).
  site [--decks a,b] [--out dir]
                               The demo website: landing page + decks under demo/ (default dist/site).
  new slide <deck> <name>      Add decks/<deck>/slides/NNN-<name>.tsx from the template.
  new deck <name> [--root dir] Scaffold a deck (default root: decks/).
  comments [--deck d] [--all] [--json]
                               What people asked for: words, file and line, picture, step. Works with no server.
  comments done|reply|reopen|wontfix <id> "text" [--as name]
                               Answer a comment. watch [--deck d] prints new ones as they arrive.
  claim <slide> [--as name]    Say you are working on a slide (.lab/claims). Fails if another agent holds it.
  release <slide> [--as name]  Give it back.
  help                         This text.

<slide> is [deck/]slide. Deck roots: decks/, folders in slidelab.local.json, and $SLIDELAB_DECKS.
Time rules for slides are in AGENTS.md.`

function agentName(args: Args): string {
  return flag(args, 'as') ?? process.env.LAB_AGENT ?? process.env.USER ?? 'agent'
}

async function fetchDecks(url: string): Promise<DeckListing[]> {
  const res = (await (await fetch(`${url}/__lab/api/decks`)).json()) as { decks?: DeckListing[]; error?: string }
  if (!res.decks) throw new LabError(res.error ?? 'Could not list decks')
  return res.decks
}

async function list(): Promise<void> {
  await withServer(async (url) => {
    for (const d of await fetchDecks(url)) {
      console.log(`${d.id}  "${d.title}"  [${d.root}]${d.hidden ? '  hidden' : ''}`)
      if (d.error) console.log(`  BROKEN deck file  ${problemLine(d.file ?? 'deck.ts', d.error)}`)
      for (const s of d.slides) {
        if (s.error) {
          console.log(`  ${s.id}  BROKEN  ${problemLine(s.file, s.error)}`)
          continue
        }
        const c = readClaim(d.id, s.id)
        const steps = s.steps.length > 1 ? `  steps: ${s.steps.join(', ')}` : ''
        console.log(`  ${s.id}  ${s.title}${steps}${s.pdf !== 'last' ? `  pdf: ${JSON.stringify(s.pdf)}` : ''}${c ? `  (claimed by ${c.agent})` : ''}`)
      }
    }
  })
}

function summary(r: SlideReport, renderer: string): string {
  const n = (level: string) => r.issues.filter((i) => i.level === level).length
  const steps = r.steps.map((s) => (s === r.step ? `[${s}]` : s)).join(' ')
  const lines = [`${r.deck}/${r.slide}@${r.step}  steps: ${steps}  (${renderer}, ready ${r.timing.readyMs} ms)`, `image: ${r.image}`]
  lines.push(`issues: ${n('error')} error, ${n('warn')} warn, ${n('info')} info${r.issues.length ? '' : '  (clean)'}`)
  for (const i of r.issues) {
    lines.push(`  ${i.level.padEnd(5)} ${i.rule}: ${i.message}`)
    if (i.fix && i.level !== 'info') lines.push(`        fix: ${i.fix}`)
  }
  lines.push(`json: ${r.image.replace(/\.png$/, '.json')}  (${r.elements.length} elements, ${r.scenes.length} scenes, source ${r.file})`)
  return lines.join('\n')
}

async function inspectCmd(args: Args): Promise<number> {
  const target = args.positional[1]
  if (!target) throw new LabError('Usage: npx lab inspect <slide>[@step] [--all-steps]')
  const spec = parseSpec(target, flag(args, 'deck'))
  if (args.flags.has('all-steps')) spec.step = 'all'
  const { launchBrowser } = await import('./browser.ts')
  const { inspect } = await import('./inspect.ts')
  const { browser, renderer } = await launchBrowser(flag(args, 'gpu') === 'off' ? 'off' : 'auto')
  try {
    return await withServer(async (url) => {
      const decks = await fetchDecks(url)
      const reports = await inspect({ baseUrl: url, browser, decks, spec })
      // The pictures look wrong when the deck file or its theme was left out, and nothing on the slide says so.
      const broken = decks.filter((d) => d.error && reports.some((r) => r.deck === d.id))
      for (const d of broken) console.error(`BROKEN deck ${d.id}: ${problemLine(d.file ?? 'deck.ts', d.error!)}\n`)
      if (args.flags.has('json')) console.log(JSON.stringify(reports.length === 1 ? reports[0] : reports, null, 2))
      else console.log(reports.map((r) => summary(r, renderer)).join('\n\n'))
      return broken.length > 0 || reports.some((r) => r.issues.some((i) => i.level === 'error')) ? 1 : 0
    })
  } finally {
    await browser.close()
  }
}

/** A PDF is the thing that gets submitted: never make one that quietly lacks a slide. */
function refuseIfBroken(decks: DeckListing[], id: string): void {
  const deck = decks.find((d) => d.id === id)
  if (!deck) return // exportDeck says which decks exist
  const bad = deck.slides.filter((s) => s.error)
  if (!deck.error && bad.length === 0) return
  const lines = [...(deck.error ? [problemLine(deck.file ?? 'deck.ts', deck.error)] : []), ...bad.map((s) => problemLine(s.file, s.error!))]
  throw new LabError(`Not exporting "${id}": ${lines.length === 1 ? 'a file does not load' : `${lines.length} files do not load`}.\n  ${lines.join('\n  ')}\nFix ${lines.length === 1 ? 'it' : 'them'} first (npx lab list shows what is broken).`)
}

async function exportCmd(args: Args): Promise<number> {
  const deck = args.positional[1]
  if (!deck) throw new LabError('Usage: npx lab export <deck> [--slides a,b] [--max-mb 10]')
  const maxMB = numberFlag(args, 'max-mb', { min: 0.1, max: 1000 })
  const slides = flag(args, 'slides')?.split(',').map((s) => s.trim()).filter(Boolean)
  if (flag(args, 'slides') !== undefined && slides?.length === 0) throw new LabError('--slides needs slide ids, e.g. --slides intro,results')
  const { launchBrowser } = await import('./browser.ts')
  const { exportDeck } = await import('./export.ts')
  const { browser, renderer } = await launchBrowser(flag(args, 'gpu') === 'off' ? 'off' : 'auto')
  try {
    return await withServer(async (url) => {
      const decks = await fetchDecks(url)
      refuseIfBroken(decks, deck)
      const report = await exportDeck({
        baseUrl: url,
        browser,
        renderer,
        decks,
        deck,
        slides,
        maxMB,
      })
      console.log(report.text)
      return report.passed ? 0 : 1
    })
  } finally {
    await browser.close()
  }
}

async function videoCmd(args: Args): Promise<number> {
  const deck = args.positional[1]
  if (!deck) throw new LabError('Usage: npx lab video <deck> [--out file.mp4] [--fps 60] [--size 720p] [--hold 2.5] [--slides a,b] [--from slide[@step]] [--to slide[@step]]')
  const slides = flag(args, 'slides')?.split(',').map((s) => s.trim()).filter(Boolean)
  if (flag(args, 'slides') !== undefined && slides?.length === 0) throw new LabError('--slides needs slide ids, e.g. --slides intro,results')
  const fps = numberFlag(args, 'fps', { min: 1, max: 120, integer: true })
  const hold = numberFlag(args, 'hold', { min: 0, max: 600 })
  const { findFfmpeg } = await import('./ffmpeg.ts')
  const ffmpeg = findFfmpeg() // before the browser: a missing ffmpeg should fail in a second
  const entry = scanDecks(deckRoots()).find((d) => d.id === deck)
  const { launchBrowser } = await import('./browser.ts')
  const { renderVideo } = await import('./video.ts')
  const { browser, renderer } = await launchBrowser(flag(args, 'gpu') === 'off' ? 'off' : 'auto')
  try {
    return await withServer(async (url) => {
      const decks = await fetchDecks(url)
      if (!entry) throw new LabError(`No deck "${deck}". Decks: ${decks.map((d) => d.id).join(', ') || '(none)'}`)
      const out = resolve(flag(args, 'out') ?? `exports/${deck}.mp4`)
      console.log(`making ${out}  (${renderer}; ffmpeg: ${ffmpeg.path})`)
      const r = await renderVideo({ baseUrl: url, browser, decks, deck, deckDir: entry.dir, slides, fps, size: flag(args, 'size'), hold, from: flag(args, 'from'), to: flag(args, 'to'), out, ffmpeg, log: (l) => console.log(l) })
      const sounds = r.starts.filter((s) => s.sound).length
      console.log(`done: ${r.file}\n  ${r.width}x${r.height}, ${r.fps} fps, ${Math.floor(r.seconds / 60)}:${String(Math.round(r.seconds % 60)).padStart(2, '0')} long, ${r.frames} frames (${r.captured} pictures taken), ${r.steps} steps${sounds ? `, ${sounds} sound file${sounds === 1 ? '' : 's'}` : ''}`)
      for (const w of r.warnings) console.log(`  warning: ${w}`)
      return 0
    })
  } finally {
    await browser.close()
  }
}

async function stillsCmd(args: Args): Promise<number> {
  const deck = args.positional[1]
  if (!deck) throw new LabError('Usage: npx lab stills <deck> [--slides a,b] [--quality 82]')
  const slides = flag(args, 'slides')?.split(',').map((s) => s.trim()).filter(Boolean)
  if (flag(args, 'slides') !== undefined && slides?.length === 0) throw new LabError('--slides needs slide ids, e.g. --slides pack,cell')
  const quality = numberFlag(args, 'quality', { min: 1, max: 100, integer: true })
  const known = scanDecks(deckRoots())
  const entry = known.find((d) => d.id === deck)
  if (!entry) throw new LabError(`No deck "${deck}". Decks: ${known.map((d) => d.id).join(', ') || '(none)'}`) // before a browser is started
  const { launchBrowser } = await import('./browser.ts')
  const { makeStills } = await import('./stills.ts')
  const { browser, renderer } = await launchBrowser(flag(args, 'gpu') === 'off' ? 'off' : 'auto')
  try {
    if (renderer === 'no WebGL') throw new LabError('This browser has no WebGL, and the pictures are made by drawing the model. Run it where 3D works (or with --gpu off for software drawing).')
    return await withServer(async (url) => {
      const decks = await fetchDecks(url)
      console.log(`making pictures of the 3D scenes of ${deck}  (${renderer})`)
      const r = await makeStills({ baseUrl: url, browser, decks, deck, deckDir: entry.dir, slides, quality, log: (l) => console.log(`  ${l}`) })
      const kb = Math.round(r.written.reduce((n, w) => n + w.bytes, 0) / 1024)
      const first = r.written[0]
      console.log(`done: ${r.written.length} picture${r.written.length === 1 ? '' : 's'}, ${kb} KB${first ? `, ${first.width}x${first.height}` : ''} -> ${r.dir}`)
      if (r.withoutScene.length) console.log(`  no 3D scene: ${r.withoutScene.join(', ')}`)
      if (r.removed.length) console.log(`  removed (step or slide gone): ${r.removed.join(', ')}`)
      for (const w of r.warnings) console.log(`  warning: ${w}`)
      return 0
    })
  } finally {
    await browser.close()
  }
}

async function build(args: Args): Promise<void> {
  const ids = args.positional.slice(1)
  if (ids.length === 0) throw new LabError('Usage: npx lab build <deck...> [--out dir]')
  const out = resolve(flag(args, 'out') ?? `dist/${ids.join('-')}`)
  await buildDecks(ids, out)
  console.log(`built ${ids.join(', ')} -> ${out}\nOpen index.html through any static web server; it works from a sub-path.`)
}

async function siteCmd(args: Args): Promise<void> {
  const { buildSite } = await import('./site.ts')
  const decks = flag(args, 'decks')?.split(',').map((s) => s.trim()).filter(Boolean)
  if (flag(args, 'decks') !== undefined && decks?.length === 0) throw new LabError('--decks needs deck ids, e.g. --decks demo-components,demo-effects')
  const report = await buildSite({ decks, out: flag(args, 'out') })
  console.log(`built the demo website -> ${report.out}\n  decks: ${report.decks.join(', ')}  (live deck on the page: ${report.hero})\n  pdf: ${report.pdfs.length ? report.pdfs.join(', ') : 'none (no exports/<deck>.pdf yet)'}\nServe the folder from any path, for example: npx vite preview --outDir ${report.out}`)
}

async function dev(args: Args): Promise<void> {
  const running = await existingServer()
  if (running) {
    console.log(`Already running: ${running}`)
    return
  }
  const server = await startServer({ keep: true, port: numberFlag(args, 'port', { min: 1, max: 65535, integer: true }) ?? 5173 })
  const stop = () => void server.stop().then(() => process.exit(0))
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
  console.log(`SlideLab dev server: ${server.url}  (Ctrl-C to stop; other lab commands will reuse it)`)
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2))
  const [cmd, sub] = args.positional
  switch (cmd) {
    case undefined:
    case 'help':
      console.log(HELP)
      return 0
    case 'dev':
      await dev(args)
      return -1 // the server keeps the process alive
    case 'list':
      await list()
      return 0
    case 'inspect':
      return inspectCmd(args)
    case 'export':
      return exportCmd(args)
    case 'video':
      return videoCmd(args)
    case 'stills':
      return stillsCmd(args)
    case 'present': {
      const { presentCmd } = await import('./present-cli.ts')
      return presentCmd(args)
    }
    case 'review': {
      const { reviewCmd } = await import('./review-cli.ts')
      return reviewCmd(args)
    }
    case 'build':
      await build(args)
      return 0
    case 'site':
      await siteCmd(args)
      return 0
    case 'new':
      if (sub === 'slide' && args.positional[2] && args.positional[3]) {
        console.log(`created ${newSlide(args.positional[2], args.positional[3])}`)
      } else if (sub === 'deck' && args.positional[2]) {
        const r = newDeck(args.positional[2], flag(args, 'root'))
        console.log(`created ${r.dir}${r.note ? `\n${r.note}` : ''}`)
      } else throw new LabError('Usage: npx lab new slide <deck> <name>  |  npx lab new deck <name> [--root dir]')
      return 0
    case 'comments':
      return commentsCmd(args)
    case 'claim':
    case 'release': {
      const target = args.positional[1]
      if (!target) throw new LabError(`Usage: npx lab ${cmd} <slide>`)
      const spec = parseSpec(target, flag(args, 'deck'))
      console.log((cmd === 'claim' ? claim : release)(spec, agentName(args)))
      return 0
    }
    default:
      throw new LabError(`Unknown command "${cmd}". Try: npx lab help`)
  }
}

main().then(
  (code) => {
    if (code >= 0) process.exit(code)
  },
  (e: unknown) => {
    console.error(e instanceof LabError ? e.message : e instanceof Error ? (e.stack ?? e.message) : String(e))
    process.exit(1)
  },
)
