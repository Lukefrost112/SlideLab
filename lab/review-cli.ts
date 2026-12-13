import { execFile, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { setPriority, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { numberFlag } from './args.ts'
import type { Args } from './args.ts'
import { buildDecks } from './build.ts'
import { findDeckEntry, writeAtomic } from './comments.ts'
import { LabError } from './errors.ts'
import { readCopy, startReviewServer } from './review-server.ts'
import { displayPath, deckRoots, repoRoot } from './roots.ts'
import { withoutPrivateSlides } from './vite-plugin.ts'

// `lab review start <deck> [--tunnel]`, `stop`, `status`. Nothing here runs unless somebody starts it, and it does not come back after a restart.

const run = promisify(execFile)
const HOME = resolve(repoRoot, '.lab/review') // .lab is git-ignored
const STATE = join(HOME, 'state.json')
const LOG = join(HOME, 'review.log')
const PASSWORD = join(HOME, 'password.txt')
const CLI = resolve(repoRoot, 'lab/cli.ts')
const USAGE = 'Usage: npx lab review start <deck> [--tunnel] [--port n] [--hours 12] [--new-password]  |  npx lab review stop  |  npx lab review status'

interface State { pid: number; tunnelPid?: number; deck: string; port: number; url?: string; since: string; stage: 'ready' | 'failed'; error?: string }

const nap = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

function readState(): State | null {
  try {
    return JSON.parse(readFileSync(STATE, 'utf8')) as State
  } catch {
    return null
  }
}

/** Is `pid` alive and still the program we started (numbers get reused)? */
function alive(pid: number | undefined, word: string): boolean {
  if (!pid) return false
  try {
    process.kill(pid, 0)
  } catch {
    return false
  }
  try {
    return readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes(word)
  } catch {
    return process.platform !== 'linux'
  }
}

function password(fresh: boolean): string {
  mkdirSync(HOME, { recursive: true, mode: 0o700 })
  if (fresh || !existsSync(PASSWORD)) {
    writeFileSync(PASSWORD, `${randomBytes(18).toString('base64url')}\n`, { mode: 0o600 })
    chmodSync(PASSWORD, 0o600)
  }
  return readFileSync(PASSWORD, 'utf8').trim()
}

const cloudflared = () => process.env.LAB_CLOUDFLARED ?? 'cloudflared'

async function start(args: Args): Promise<number> {
  const deck = args.positional[2]
  if (!deck) throw new LabError(USAGE)
  findDeckEntry(deck)
  const tunnel = args.flags.has('tunnel')
  const old = readState()
  if (old && alive(old.pid, 'review')) throw new LabError(`Already running for "${old.deck}" (${old.url ?? `http://127.0.0.1:${old.port}`}). Stop it first: npx lab review stop`)
  if (tunnel) {
    await run(cloudflared(), ['--version']).catch(() => {
      throw new LabError('--tunnel needs the program cloudflared. If you have the file, name it: LAB_CLOUDFLARED=/path/to/cloudflared npx lab review start <deck> --tunnel\n  Otherwise: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/')
    })
  }
  password(args.flags.has('new-password'))
  rmSync(STATE, { force: true })
  const out = openSync(LOG, 'w', 0o600)
  const port = numberFlag(args, 'port', { min: 1, max: 65535, integer: true })
  const hours = numberFlag(args, 'hours', { min: 0.1, max: 72 }) ?? 12
  console.log(`Building "${deck}"...`)
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', CLI, 'review', 'serve', deck, '--hours', String(hours), ...(port ? ['--port', String(port)] : []), ...(tunnel ? ['--tunnel'] : [])], { cwd: repoRoot, detached: true, stdio: ['ignore', out, out] })
  child.unref()
  let gone = false
  child.on('exit', () => (gone = true))
  for (let i = 0; i < 600; i++) {
    await nap(250)
    const s = readState()
    if (s?.stage === 'ready') {
      console.log(`\nOn. It stops by itself after ${hours} hours, or with:  npx lab review stop`)
      console.log(`  On this computer:  http://127.0.0.1:${s.port}/`)
      if (s.url) console.log(`  Public link:       ${s.url}/`)
      else console.log('  No public link (start with --tunnel to make one).')
      console.log(`  Password:          in ${PASSWORD}`)
      return 0
    }
    if (gone || s?.stage === 'failed') throw new LabError(`It did not start. ${s?.error ?? ''}\n${readFileSync(LOG, 'utf8').slice(-1500)}`)
  }
  throw new LabError(`It did not start in time. See ${LOG}`)
}

async function stop(): Promise<number> {
  const s = readState()
  if (!s || !(alive(s.pid, 'review') || alive(s.tunnelPid, 'tunnel'))) {
    rmSync(STATE, { force: true })
    console.log('Not running.')
    return 0
  }
  // The way in goes first.
  if (alive(s.tunnelPid, 'tunnel')) process.kill(s.tunnelPid!, 'SIGTERM')
  if (alive(s.pid, 'review')) process.kill(s.pid, 'SIGTERM')
  for (let i = 0; i < 40 && (alive(s.pid, 'review') || alive(s.tunnelPid, 'tunnel')); i++) await nap(100)
  if (alive(s.tunnelPid, 'tunnel')) process.kill(s.tunnelPid!, 'SIGKILL')
  if (alive(s.pid, 'review')) process.kill(s.pid, 'SIGKILL')
  rmSync(STATE, { force: true })
  console.log('Stopped. The link no longer works.')
  return 0
}
/** The tunnel program can keep running after its public address is gone, so the address itself is asked. Our own server answers without a password only with the sign-in page (below 500); the tunnel's host answers 502 or 530 when nothing is behind the address. */
export async function publicState(url: string, ask: typeof fetch = fetch): Promise<string> {
  try {
    const r = await ask(`${url}/`, { redirect: 'manual', signal: AbortSignal.timeout(8000) })
    await r.body?.cancel()
    return r.status < 500 ? 'the link answers' : `THE LINK IS DEAD (${r.status}): stop and start again for a new one`
  } catch {
    return 'THE LINK DOES NOT ANSWER from this computer: if the internet works here, stop and start again for a new one'
  }
}


async function status(): Promise<number> {
  const s = readState()
  if (!s || !alive(s.pid, 'review')) {
    console.log('Not running.')
    return 0
  }
  console.log(`Running since ${s.since} for "${s.deck}"\n  http://127.0.0.1:${s.port}/${s.url ? `\n  ${s.url}/  (${alive(s.tunnelPid, 'tunnel') ? await publicState(s.url) : 'TUNNEL CLOSED: stop and start again'})` : ''}\n\n${readFileSync(LOG, 'utf8').split('\n').slice(-12).join('\n')}`)
  return 0
}

/** Newest change in these folders, as a text to compare: names, times and sizes. Comments and private files do not change what reviewers see. */
function fingerprint(dirs: string[]): string {
  const out: string[] = []
  for (const dir of dirs) {
    for (const e of readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (!e.isFile() || /\.tmp$|~$|\.private\.json$|(^|[/\\])comments([/\\]|$)/.test(join(e.parentPath.slice(dir.length), e.name))) continue
      try {
        const s = statSync(join(e.parentPath, e.name))
        out.push(`${e.parentPath}/${e.name}:${s.mtimeMs}:${s.size}`)
      } catch {
        /* gone in the meantime */
      }
    }
  }
  return out.sort().join('\n')
}

async function serve(args: Args): Promise<number> {
  const deckName = args.positional[2]!
  const log = (l: string) => console.log(`${new Date().toLocaleTimeString('en-GB')}  ${l}`)
  const publicDeck = () => withoutPrivateSlides(findDeckEntry(deckName))
  const entry = findDeckEntry(deckName)
  const tmp = mkdtempSync(join(tmpdir(), 'slidelab-review-'))
  let n = 0
  // Each build is a process of its own, at low priority: the memory comes back afterwards, and the laptop stays usable.
  const build = async () => {
    const dir = join(tmp, String(++n))
    try {
      await run(process.execPath, ['--disable-warning=ExperimentalWarning', CLI, 'review', 'build', deckName, dir], { cwd: repoRoot, maxBuffer: 10_000_000 })
      return readCopy(dir, `${Date.now().toString(36)}${n}`)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  const dirs = [entry.dir, resolve(repoRoot, 'src')]
  let seen = fingerprint(dirs)
  const server = await startReviewServer({ deck: publicDeck, deckName, shownDir: displayPath(entry.dir, deckRoots()), password: password(false), copy: await build(), port: numberFlag(args, 'port'), log })
  log(`serving "${deckName}" on http://127.0.0.1:${server.port}`)

  let tunnel: ChildProcess | undefined
  let finished = false
  const finish = async (why: string) => {
    if (finished) return
    finished = true
    log(`stopping: ${why}`)
    tunnel?.kill('SIGTERM')
    await server.stop()
    rmSync(tmp, { recursive: true, force: true })
    if (readState()?.pid === process.pid) rmSync(STATE, { force: true })
    process.exit(0)
  }
  process.on('SIGTERM', () => void finish('asked to'))
  process.on('SIGINT', () => void finish('asked to'))
  setTimeout(() => void finish('time is up'), (numberFlag(args, 'hours') ?? 12) * 3_600_000)

  let url: string | undefined
  if (args.flags.has('tunnel')) {
    tunnel = spawn(cloudflared(), ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${server.port}`], { stdio: ['ignore', 'pipe', 'pipe'] })
    process.on('exit', () => tunnel?.kill('SIGTERM'))
    try {
      url = await new Promise<string>((ok, fail) => {
        let text = ''
        const look = (d: Buffer) => {
          if (url) return
          text = (text + d.toString()).slice(-20_000)
          const m = text.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/)
          if (m) ok(m[0])
        }
        tunnel!.stdout!.on('data', look)
        tunnel!.stderr!.on('data', look)
        tunnel!.on('error', fail)
        tunnel!.on('exit', () => fail(new Error(`cloudflared stopped:\n${text.slice(-600)}`)))
        setTimeout(() => fail(new Error('cloudflared gave no address in 60 seconds')), 60_000)
      })
    } catch (e) {
      writeAtomic(STATE, JSON.stringify({ pid: process.pid, deck: deckName, port: server.port, since: '', stage: 'failed', error: e instanceof Error ? e.message : String(e) } satisfies State))
      tunnel.kill('SIGTERM')
      await server.stop()
      rmSync(tmp, { recursive: true, force: true })
      process.exit(1)
    }
    server.allowHost(new URL(url).host)
    tunnel.on('exit', () => !finished && log('THE TUNNEL CLOSED. Stop and start again for a new link.'))
    log('the tunnel is open')
  }
  writeAtomic(STATE, JSON.stringify({ pid: process.pid, tunnelPid: tunnel?.pid, deck: deckName, port: server.port, url, since: new Date().toLocaleString('en-GB'), stage: 'ready' } satisfies State))

  // A changed file: build again and let the open pages know. A build that fails leaves the last good one on show.
  for (;;) {
    await nap(1000)
    const at = fingerprint(dirs)
    if (at === seen) continue
    await nap(600) // let a row of saves finish
    if (fingerprint(dirs) !== at) continue
    seen = at
    const t = Date.now()
    try {
      server.show(await build())
      log(`new version on show (${((Date.now() - t) / 1000).toFixed(1)} s)`)
    } catch (e) {
      log(`this change does not build, the last good version stays: ${String((e as { stderr?: string }).stderr || (e as Error).message).slice(0, 800)}`)
    }
  }
}

export async function reviewCmd(args: Args): Promise<number> {
  switch (args.positional[1]) {
    case 'start':
      return start(args)
    case 'stop':
      return stop()
    case 'status':
      return status()
    case 'serve': // what `start` runs in the background
      return serve(args)
    case 'build': // one build, in a process of its own
      setPriority(10)
      await buildDecks([args.positional[2]!], args.positional[3]!, { mode: 'review' })
      return 0
    default:
      throw new LabError(USAGE)
  }
}
