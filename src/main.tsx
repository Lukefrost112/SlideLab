import { createRoot } from 'react-dom/client'
// Static weights, not variable fonts: Chromium's PDF printer (Skia) embeds a variable font as Type 3 glyph
// procedures, which are not real fonts. Static files become TrueType.
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/inter/800.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/700.css'
import 'katex/dist/katex.min.css'
import './theme.css'
import './shell/shell.css'
import { installLab } from './core/lab.ts'
import { decks, findSlide, loadRegistry } from './core/registry.ts'
import { App } from './shell/App.tsx'
import { stepIndexOf } from './shell/Present.tsx'
import { isRemote, isStill, relayDeck } from './shell/mode.ts'
import { startRelay } from './shell/present/relay.ts'
import { currentRoute, navigate } from './shell/router.ts'

// Every deck and slide is imported one by one first; a file that fails is kept with its error and does not stop the rest.
// window.__lab appears only after that, so the lab never sees a half-made registry.
await loadRegistry()

installLab({
  current() {
    const r = currentRoute()
    const slide = r.kind === 'slide' ? findSlide(r.deck, r.slide) : undefined
    if (r.kind !== 'slide' || !slide) return null
    const stepIndex = stepIndexOf(slide.steps, r.step)
    return { deck: r.deck, slide: r.slide, step: slide.steps[stepIndex]!.id, stepIndex }
  },
  navigate(deck, slide, step, fresh = true) {
    const known = findSlide(deck, slide)!.steps.map((s) => s.id)
    if (step && !known.includes(step)) throw new Error(`goto: slide "${slide}" has no step "${step}" (steps: ${known.join(', ')})`)
    return navigate({ kind: 'slide', deck, slide, step: step ?? known[0] }, fresh)
  },
})

// A site built for one deck opens on that deck.
if (import.meta.env.PROD && decks.length === 1 && !location.hash) navigate({ kind: 'deck', deck: decks[0]!.id })

// `lab present` serves this page with the name of the deck: join its relay (windows of the laptop as the show, a paired device as a remote).
if (relayDeck && !isStill && window.parent === window) startRelay(relayDeck, isRemote ? 'remote' : 'host')

createRoot(document.getElementById('root')!).render(<App />)
