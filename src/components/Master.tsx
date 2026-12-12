import { findDeck } from '../core/registry.ts'
import { THEME_MASTERS } from './masters.tsx'

// Mounted by the shell (src/shell/Present.tsx, Lists.tsx), not exported to decks.

/** The shell mounts this next to the slide, outside the part that is rebuilt per slide. */
export function MasterLayer(props: { deck: string; slide: string }) {
  const deck = findDeck(props.deck)
  const at = deck ? deck.slides.findIndex((s) => s.id === props.slide) : -1
  if (!deck || at < 0) return null
  const slide = deck.slides[at]!
  if (slide.master === false) return null
  const Master = deck.def.master ?? THEME_MASTERS[deck.def.theme ?? 'signal']
  const tone = slide.master?.tone
  return (
    <div className="slide sl-master" data-master="" data-tone={tone}>
      <Master
        deck={deck.id}
        deckTitle={deck.def.title}
        title={slide.title}
        number={at + 1}
        total={deck.slides.length}
        section={slide.master?.section}
        tone={tone}
      />
    </div>
  )
}
