import { DeckList, Overview } from './Lists.tsx'
import { Present } from './Present.tsx'
import { useRouter } from './router.ts'

const still = new URLSearchParams(location.search).get('mode') === 'still'

export function App() {
  const { route, epoch } = useRouter()
  if (route.kind === 'slide') return <Present deck={route.deck} slide={route.slide} step={route.step} epoch={epoch} still={still} />
  if (still) return null // still mode shows nothing until the driver says goto
  if (route.kind === 'deck') return <Overview deck={route.deck} />
  return <DeckList />
}
