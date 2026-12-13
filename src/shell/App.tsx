import { DeckList, Overview } from './Lists.tsx'
import { neighbour, Present, stepIndexOf } from './Present.tsx'
import { isPresenterWindow, isRemote, relayDeck } from './mode.ts'
import { Remote } from './present/Remote.tsx'
import { Presenter } from './present/Presenter.tsx'
import { findSlide } from '../core/registry.ts'
import { useRouter } from './router.ts'

const still = new URLSearchParams(location.search).get('mode') === 'still'

export function App() {
  const { route, epoch } = useRouter()
  if (isRemote && relayDeck && !still) return <Remote deck={relayDeck} />
  if (route.kind === 'slide' && isPresenterWindow && !still) return <Presenter deck={route.deck} slide={route.slide} step={route.step} epoch={epoch} neighbour={(dir) => neighbour(route.deck, route.slide, stepIndexOf(findSlide(route.deck, route.slide)?.steps ?? [], route.step), dir)} stepIndexOf={stepIndexOf} />
  if (route.kind === 'slide') return <Present deck={route.deck} slide={route.slide} step={route.step} epoch={epoch} still={still} />
  if (still) return null // still mode shows nothing until the driver says goto
  if (route.kind === 'deck') return <Overview deck={route.deck} />
  return <DeckList />
}
