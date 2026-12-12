# Track A: components, theme, charts

Owns: `src/components/`, `src/theme.css`, `decks/demo-components/`, `docs/components.md`, `docs/themes.md`.

## Theme
- Tokens only: colour roles (`bg, surface, fg, muted, line, accent, accent-2, positive, warning, danger`), a sequential and a diverging data ramp,
  type scale, spacing, radius, line weights, motion (durations and eases). A deck overrides tokens in its `theme.css`.
- `data-tone="light|dark|accent"` on any block re-maps the roles inside it, so one slide can mix tones without literals.
- Three complete themes that look like different designers made them, chosen with `theme` in `defineDeck` (types.ts edit allowed).
  Avoid the usual AI look: no navy with cyan glow, no cream with serif, no purple gradients, no glass cards everywhere, no pill badge above every title.

## Deck-wide components ("masters")
- `defineDeck({ master: Component })`: drawn around every slide (header, footer, page number, progress). Receives slide title, number, total and section.
  A slide opts out with `master: false` or changes it with `master: { section: 'x' }`. This is how one edit changes every slide.
  Masters stay still when slides change.

## Content components
`Title, Subtitle, Kicker, Text, List (steps reveal items), Columns, Grid, Stack, Spacer, Callout, Quote, Stat (number counts up), Compare (before/after),
Table (aligned numbers, highlighted cells by step), Code (highlighted lines by step), Figure (image + caption + credit), Video, Tex (aligned steps, coloured terms,
\\term labels that can be pointed at), Icon (Lucide, only those used), Timeline, Process (connected steps), Agenda, SectionBreak.`

## Pages most decks need
`PeopleTable` (any columns, e.g. name, role, ID), `LinkCard` (title, address, QR code drawn as vector, whole card clickable in the PDF),
`References` (numbered, APA or IEEE from plain objects) with `<Cite id>` in slides linking to them, `Closing`.

## Charts (SVG, text stays text)
`Plot` with `Line, Area, Bars, Points, Rule, Band, Note` children, linear/log/time axes with sensible ticks and units, direct labels instead of legends
where possible. Data may depend on the step: lines draw on, bars grow, domains move smoothly. `Sankey` for energy flows. `Diagram`: boxes and arrows
placed on a grid, arrows attach to boxes and route around them, parts appear by step.
