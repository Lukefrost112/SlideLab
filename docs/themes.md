# Themes and masters

A deck picks one theme and may set its own colours on top.

```ts
// decks/my-talk/deck.ts
export default defineDeck({ title: 'My talk', theme: 'instrument' })
```

`theme` is `signal` (default), `instrument` or `poster`. Anything else throws an error that lists these names.

| | signal | instrument | poster |
|---|---|---|---|
| Mood | Printed notice, plain and hard | Lab bench readout | Sticker sheet, loud and friendly |
| Type | Archivo, heavy titles, uppercase labels | IBM Plex Sans Condensed titles, Plex Sans text, Plex Mono labels | Bricolage Grotesque throughout |
| Default tone | light, off-white, ink, vermilion | dark, graphite, amber, dot-grid ground | yellow, ink, cobalt |
| Layout habit | Left-aligned, rules instead of boxes, square marks | Thin frames, crop marks, tick-scale status line | Big radii, round page number, thick progress bar |
| Header and footer | Section and number over a rule, red progress edge | Section, deck and ticks | Small tag, bar, circled number |
| Best for | Facts and arguments | Data, engineering, code | Short talks, teaching, a lively room |

Fonts are static `@fontsource` packages imported by `src/theme.css`, so they are embedded in the PDF as TrueType and work offline.

## Tokens
Components read CSS variables; a deck can override any of them in `decks/<name>/theme.css`, using `.stage[data-deck='name'] { ... }` (theme rules are wrapped in `:where()`, so the deck's rules always win).

- Colour roles (per tone): `--color-bg, surface, fg, muted, line, grid, accent, accent-2, positive, warning, danger, on-accent, wash`.
- Data colours: `--series-1..6` (categorical, validated for colour-blind separation), `--seq-1..7`, `--div-1..7`.
- Type: `--font-display, --font-sans, --font-label`, sizes `--text-display, title, heading, body, small, label`. Nothing set by the theme is below 24px on the 1920 stage.
- Space: `--space-1..6`, `--margin`, `--content-top`, `--content-bottom`.
- Marks: `--rule`, `--rule-thin`, `--radius`, `--radius-lg`, motion `--motion-*`, `--ease`.

Tones: `data-tone="light|dark|accent"` on any element re-maps the colour roles for it. `Frame tone`, `Slide tone` and `Panel tone` set it for you; the contrast of every role pair on every tone is covered by `tests/unit/tokens.test.ts`.

## Master (header, footer, progress)
Drawn by the shell outside the slide, so it does not re-animate on a step change. It has the deck title, section, slide number and progress.

```ts
defineSlide({ title: 'Costs', master: { section: 'Costs' }, component: ... })   // set the section label
defineSlide({ title: 'Cover', master: false, component: ... })                  // no master here
defineSlide({ title: 'Night', master: { tone: 'dark' }, component: ... })        // master on another tone
```

A deck can replace the master: `defineDeck({ master: MyMaster })`, where `MyMaster` takes `{ deck, deckTitle, title, number, total, section, tone }`.

Limits: the master is not probed by `lab inspect` (it is not part of the slide's elements), so check it by looking at the screenshots. In the PDF its text is in the text layer once per page.

`ThemeScope` (specimen slides only) draws content, and optionally that theme's master, in another theme inside the current slide. `decks/demo-components` uses it to show all three themes.
