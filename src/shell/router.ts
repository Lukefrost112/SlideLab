import { useSyncExternalStore } from 'react'
import { isStill } from './mode.ts'
import { listen, send } from './present/sync.ts'

// Hash routes: #/ list, #/<deck> overview, #/<deck>/<slide>/<step> present.

export type Route =
  | { kind: 'list' }
  | { kind: 'deck'; deck: string }
  | { kind: 'slide'; deck: string; slide: string; step?: string }

export function parseHash(hash: string): Route {
  const [deck, slide, step] = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  if (!deck) return { kind: 'list' }
  if (!slide) return { kind: 'deck', deck }
  return { kind: 'slide', deck, slide, step }
}

export function formatHash(route: Route): string {
  if (route.kind === 'list') return '#/'
  if (route.kind === 'deck') return `#/${route.deck}`
  return `#/${route.deck}/${route.slide}${route.step ? `/${route.step}` : ''}`
}

interface Snapshot { route: Route; epoch: number }

let snap: Snapshot = { route: parseHash(location.hash), epoch: 0 }
const listeners = new Set<() => void>()

function sameSlide(a: Route, b: Route): boolean {
  return a.kind === 'slide' && b.kind === 'slide' && a.deck === b.deck && a.slide === b.slide
}

function set(route: Route, fresh: boolean): void {
  const epoch = fresh || !sameSlide(route, snap.route) ? snap.epoch + 1 : snap.epoch
  snap = { route, epoch }
  for (const fn of listeners) fn()
}

addEventListener('popstate', () => set(parseHash(location.hash), false))

const sync = !isStill && window.parent === window // stills and decks shown in a frame stand alone

/** Where each deck was last left, so a crash or a closed window can be picked up again (the overview offers it). */
export function resumePoint(deck: string): { slide: string; step: string } | null {
  try {
    const v = JSON.parse(localStorage.getItem(`slidelab.resume.${deck}`) ?? 'null') as { slide?: string; step?: string } | null
    return v && v.slide && v.step ? { slide: v.slide, step: v.step } : null
  } catch {
    return null
  }
}

/**
 * Go somewhere. `fresh` forces the slide to be mounted from scratch even if the route is the same.
 * `remote`: the move came from another window of the same deck, so it is not sent back.
 */
export function navigate(route: Route, fresh = false, remote = false): number {
  const hash = formatHash(route)
  if (location.hash !== hash) history.pushState(null, '', `${location.search}${hash}`)
  set(route, fresh)
  if (sync && route.kind === 'slide' && route.step) {
    try {
      localStorage.setItem(`slidelab.resume.${route.deck}`, JSON.stringify({ slide: route.slide, step: route.step }))
    } catch {
      /* ignore */
    }
    if (!remote) send({ t: 'pos', deck: route.deck, slide: route.slide, step: route.step, ...(fresh ? { fresh: true } : {}) })
  }
  return snap.epoch
}

// Another window of the same deck (the presenter's, or the audience's) moved: follow. A window that shows something else stays.
if (sync) {
  listen((m) => {
    if (m.t !== 'pos') return
    const r = snap.route
    if (r.kind === 'slide' && r.deck === m.deck && (m.fresh || r.slide !== m.slide || r.step !== m.step)) {
      navigate({ kind: 'slide', deck: m.deck, slide: m.slide, step: m.step }, !!m.fresh, true)
    }
  })
}

export function useRouter(): Snapshot {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => snap,
  )
}

export function currentRoute(): Route {
  return snap.route
}
