import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer as netServer } from 'node:net'
import { resolve } from 'node:path'
import { repoRoot } from './roots.ts'

// Commands reuse a running dev server (recorded in .lab/server.json) or start a short-lived one.

const record = resolve(repoRoot, '.lab/server.json')

export interface RunningServer { url: string; stop(): Promise<void> }

async function alive(url: string, pid: number): Promise<boolean> {
  try {
    process.kill(pid, 0)
    const info = (await (await fetch(`${url}/__lab/api/info`, { signal: AbortSignal.timeout(1500) })).json()) as { root?: string }
    return info.root === repoRoot // another folder's server may have reused the port
  } catch {
    return false
  }
}

export async function existingServer(): Promise<string | null> {
  if (!existsSync(record)) return null
  const { url, pid } = JSON.parse(readFileSync(record, 'utf8')) as { url: string; pid: number }
  return (await alive(url, pid)) ? url : null
}

export function freePort(): Promise<number> {
  return new Promise((ok, fail) => {
    const s = netServer()
    s.once('error', fail)
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as { port: number }
      s.close(() => ok(port))
    })
  })
}

/** Start Vite from this folder. `keep` writes .lab/server.json so other commands can reuse it. */
export async function startServer(opts: { keep: boolean; port?: number }): Promise<RunningServer> {
  const { createServer } = await import('vite')
  const port = opts.port ?? (await freePort())
  const server = await createServer({
    root: repoRoot,
    logLevel: opts.keep ? 'info' : 'error',
    clearScreen: false,
    server: opts.keep ? { host: 'localhost', port } : { host: 'localhost', port, strictPort: true, hmr: false, watch: null },
  })
  await server.listen()
  const url = (server.resolvedUrls?.local[0] ?? `http://localhost:${port}/`).replace(/\/$/, '')
  if (opts.keep) {
    mkdirSync(resolve(repoRoot, '.lab'), { recursive: true })
    writeFileSync(record, JSON.stringify({ url, pid: process.pid }))
  }
  return {
    url,
    async stop() {
      if (opts.keep) rmSync(record, { force: true })
      await server.close()
    },
  }
}

/** Run `fn` against a dev server: the running one if there is one, else a temporary one that is stopped afterwards. */
export async function withServer<T>(fn: (url: string) => Promise<T>): Promise<T> {
  const url = await existingServer()
  if (url) return fn(url)
  const temp = await startServer({ keep: false })
  try {
    return await fn(temp.url)
  } finally {
    await temp.stop()
  }
}
