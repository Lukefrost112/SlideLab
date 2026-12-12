// Words for things that go wrong in a slide or deck file. No dependencies: the shell, the registry and the CLI all use these.

/** An exception as one person-readable string: "TypeError: x is undefined". */
export function describeError(e: unknown): string {
  if (e instanceof Error) {
    const named = e.name && e.name !== 'Error' && !e.message.startsWith(e.name) ? `${e.name}: ` : ''
    const text = `${named}${e.message}`
    // The browser's own wording for a module that would not load says nothing about why. The dev server's log does.
    if (/Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i.test(text)) {
      return 'The file, or a file it imports, could not be loaded (the dev server prints the reason).'
    }
    return text
  }
  return String(e)
}

/** Several lines (a code frame, say) as one line, cut at `max` characters. For CLI output and for errors that travel as one line. */
export function oneLine(text: string, max = 400): string {
  const flat = text.replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

/** "<file>: <what is wrong>" */
export function problemLine(file: string, error: string): string {
  return `${file}: ${oneLine(error)}`
}
