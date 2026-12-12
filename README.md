# SlideLab

Slides written by AI agents, presented by people.

A slide is a small piece of code. An agent writes it, looks at a picture of it, reads a list of what is wrong, and fixes it.
People present the result in a browser and hand in a PDF that has been compared with the screen, page by page.
There is no editor for people, on purpose.

![A slide: the temperature range a battery likes, with a thermometer along the edge](docs/images/comfort-window.png)

![A 3D battery pack, drawn live in the slide](docs/images/pack-3d.png)

## Start

Needs Node 22.18 or newer.

```bash
npm install
npx playwright install chromium   # once, for inspect and export
npm run dev                       # open the printed address
```

Inspect and export also need `poppler` and a few browser libraries:

- Debian, Ubuntu: `npx playwright install-deps chromium && sudo apt install poppler-utils`
- Arch: `sudo pacman -S --needed at-spi2-core libxcomposite libxdamage poppler`

Some sample decks are hidden from the start page. Open them by address: `#/demo-components`, `#/demo-effects`.

| Key | While presenting |
|---|---|
| → ↓ Space Enter, or click | Next step |
| ← ↑ Backspace | Previous step |
| `f` | Full screen |
| `m` | Less motion, or full motion again |
| `o` | All slides |

## What a slide looks like

```tsx
import { defineSlide, Frame, Line, Plot, Rule } from 'slidelab'

export default defineSlide({
  title: 'Discharge curve',
  steps: ['curve', 'limit'],
  component: () => (
    <Frame title="The voltage drops slowly, then all at once">
      <Plot x={{ label: 'Time', unit: 'h', domain: [0, 2] }} y={{ label: 'Voltage', unit: 'V', domain: [2.6, 4.2] }} title="Sample cell">
        <Line data={[[0, 4.1], [1, 3.7], [1.8, 3.4], [2, 2.9]]} label="Cell" at="curve" />
        <Rule y={3} label="Cut-off 3.0 V" at="limit" />
      </Plot>
    </Frame>
  ),
})
```

Save it as `decks/my-talk/slides/010-curve.tsx`. `at="limit"` means the line appears at that step.

## The loop an agent works in

```bash
npx lab new deck my-talk          # start a deck
npx lab new slide my-talk curve   # add a slide
npx lab inspect my-talk/curve --all-steps
npx lab export my-talk            # exports/my-talk.pdf
npx lab build my-talk             # a static site with only this deck
```

`inspect` writes a picture and a JSON file for every step. The JSON lists each element with its position, size, colour contrast and
the source line it came from, and it reports problems such as overlapping text, text that is too small, missing fonts or stretched images.

`export` prints every page, turns the PDF back into pictures and compares them with the screen. Text stays real text: sharp, searchable and
selectable. A page that cannot be printed exactly becomes a full picture with the text underneath, and the report says why.

## What is in the box

- **Components**: titles, tables, maths, code, timelines, references, link cards with QR codes, charts, Sankey and flow diagrams.
- **Three themes**: `signal`, `instrument` and `poster`. All colours, fonts and sizes are tokens that a deck can override.
- **Effects**: slide transitions, things that morph from one slide to the next, text animation, shader backgrounds, particles.
- **3D** with React Three Fiber, drawn live while presenting and sharp in the PDF.

All of it runs on one clock that can be played or jumped to any moment. That is why a still, a PDF page and the live slide always agree.

## Not there yet

Early version, still changing. In progress: exploded views, cutaways and part labels for 3D models. Planned: comments that people leave
on a slide for an agent to act on, a presenter window with notes, laser and pen, and video export. See the [roadmap](docs/ROADMAP.md).

## Your own decks

`decks/` holds samples. Keep real decks in their own folder or repo and point SlideLab at it with a `slidelab.local.json`:

```json
{ "deckRoots": ["../my-decks"] }
```

## Documentation

| Read | For |
|---|---|
| [AGENTS.md](AGENTS.md) | Where an AI agent starts |
| [Components](docs/components.md), [themes](docs/themes.md), [effects](docs/effects.md) | Building slides |
| [Architecture](docs/ARCHITECTURE.md) | How it works and what must not break |
| [Roadmap](docs/ROADMAP.md) | What is built and what is next |

## Checks

```bash
npm run typecheck && npm test
npm run test:e2e    # real browser and real PDFs, a few minutes
```
