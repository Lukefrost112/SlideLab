import { LabError } from './errors.ts'

export interface Args { positional: string[]; flags: Map<string, string | true> }

/** Flags that take a value; every other --flag is a switch. */
const WITH_VALUE = new Set(['deck', 'gpu', 'slides', 'max-mb', 'out', 'root', 'as', 'port'])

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
