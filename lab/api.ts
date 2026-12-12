import type { Browser } from 'playwright'
import type { DeckListing, SlideReport } from '../src/core/types.ts'
import { launchBrowser } from './browser.ts'
import { inspect } from './inspect.ts'
import type { Spec } from './spec.ts'

// The browser an HTTP request uses: started on first use and kept for later requests.
let shared: Promise<Browser> | null = null

export async function inspectForApi(origin: string, spec: Spec): Promise<SlideReport[]> {
  shared ??= launchBrowser().then((l) => l.browser)
  const browser = await shared
  const listing = (await (await fetch(`${origin}/__lab/api/decks`)).json()) as { decks: DeckListing[] }
  const reports = await inspect({ baseUrl: origin, browser, decks: listing.decks, spec })
  // The API hands out the picture as a URL; the file on disk keeps the repo-relative path.
  return reports.map((r) => ({ ...r, image: `${origin}/__lab/files/${r.image.replace(/^\.lab\//, '')}` }))
}
