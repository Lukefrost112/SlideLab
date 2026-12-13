import { LabError } from './errors.ts'

export interface Args { positional: string[]; flags: Map<string, string | true> }

/** Flags that take a value; every other --flag is a switch. */
const WITH_VALUE = new Set(['deck', 'decks', 'gpu', 'slides', 'max-mb', 'out', 'root', 'as', 'port', 'fps', 'size', 'hold', 'from', 'to', 'hours', 'quality'])

export function parseArgs(argv: string[]): Args {
  const positional: string[] = []
  const flags = new Map<string, string | true>()
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (!a.startsWith('--')) {
      positional.push(a)
      continue
    }
    const name = a.slice(2)
    if (!WITH_VALUE.has(name)) flags.set(name, true)
    else {
      const v = argv[++i]
      if (v === undefined) throw new LabError(`--${name} needs a value`)
      flags.set(name, v)
    }
  }
  return { positional, flags }
}

export function flag(args: Args, name: string): string | undefined {
  const v = args.flags.get(name)
  return typeof v === 'string' ? v : undefined
}

/** A numeric flag, or undefined when absent. "--max-mb abc" is an error, not NaN. */
export function numberFlag(args: Args, name: string, o: { min?: number; max?: number; integer?: boolean } = {}): number | undefined {
  const raw = flag(args, name)
  if (raw === undefined) return undefined
  const n = raw.trim() === '' ? NaN : Number(raw)
  const range = o.min !== undefined && o.max !== undefined ? ` between ${o.min} and ${o.max}` : o.min !== undefined ? ` of at least ${o.min}` : o.max !== undefined ? ` of at most ${o.max}` : ''
  if (!Number.isFinite(n) || (o.integer && !Number.isInteger(n)) || (o.min !== undefined && n < o.min) || (o.max !== undefined && n > o.max)) {
    throw new LabError(`--${name} needs ${o.integer ? 'a whole number' : 'a number'}${range}, got "${raw}"`)
  }
  return n
}
