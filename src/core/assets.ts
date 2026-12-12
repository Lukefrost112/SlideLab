// Anything async that a slide needs before it is a finished picture registers here.

const pending = new Map<string, number>()
const failed: { name: string; error?: string }[] = []

export function trackAsset(name: string, promise: Promise<unknown>): void {
  pending.set(name, (pending.get(name) ?? 0) + 1)
  const done = () => {
    const n = (pending.get(name) ?? 1) - 1
    if (n <= 0) pending.delete(name)
    else pending.set(name, n)
  }
  // A rejected asset must not hang ready(); it is reported by the probe instead.
  promise.then(done, (e) => {
    failed.push({ name, error: String(e) })
    done()
  })
}

const seen = new Set<string>()

/** Like trackAsset, but a name already tracked since the last resetAssets() is left alone (ready() may run many times). */
export function trackOnce(name: string, promise: Promise<unknown>): void {
  if (seen.has(name)) return
  seen.add(name)
  trackAsset(name, promise)
}

export function pendingAssets(): string[] {
  return [...pending.keys()]
}

export function failedAssets(): { name: string; error?: string }[] {
  return failed.slice()
}

export function resetAssets(): void {
  failed.length = 0
  seen.clear()
}

export async function waitAssets(timeoutMs: number): Promise<void> {
  const start = performance.now()
  while (pending.size > 0) {
    if (performance.now() - start > timeoutMs) {
      throw new Error(`ready() timed out after ${timeoutMs} ms, still waiting for: ${pendingAssets().join(', ')}`)
    }
    await new Promise((r) => setTimeout(r, 20))
  }
}
