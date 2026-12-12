import { useSyncExternalStore } from 'react'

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

/** Go somewhere. `fresh` forces the slide to be mounted from scratch even if the route is the same. */
export function navigate(route: Route, fresh = false): number {
  const hash = formatHash(route)
  if (location.hash !== hash) history.pushState(null, '', `${location.search}${hash}`)
  set(route, fresh)
  return snap.epoch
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
