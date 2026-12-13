# Roadmap

Each stage ends with: QA by an agent that did not write it, export checked, pushed, tagged `stage-N`.

| Stage | What | Status |
|---|---|---|
| 1 | Skeleton, clock, steps, `inspect`, PDF export | built |
| 2 | Components, theme tokens, component docs, hosted build | built |
| 3 | Effects, transitions, kinetic type, particles, gallery | built |
| 4 | 3D: named parts, states, exploded view, section cut, temperature map, flow, labels; battery, cell, nozzle, turbine, compressor and car models | built |
| 5 | Comments: click, type, agent gets it; claims | built. History and restore: not yet |
| 6 | Presenting: presenter window, laser, pen, spotlight, video export, tablet and phone remote | built. Remote not yet tried on real devices |
| 7 | Live models: sliders, heat pump and steam cycles, nozzle, battery heat | built |

`decks/tour` ("Pick a number") shows each piece once, sorted by topic: the place to look before building something new.

If time runs short, effects breadth is cut first. Never export or 3D states.

After stage 6 the baseline is complete. New features are added when a real deck needs one.

## Parallel work (stage 2 onwards)

Each worker gets its own git worktree and branch, and a list of folders only it may change. Shared files (`src/index.ts`,
`src/core/`, `package.json`, `AGENTS.md`) change only through the orchestrator, who merges one branch at a time and runs the full
checks after each merge. QA runs on the merged result, not on the separate branches.

| Track | Owns | Covers |
|---|---|---|
| A. Components | `src/components/`, theme tokens, their docs | Stage 2 |
| B. Effects | `src/effects/`, slide transitions, their docs | Stage 3 |
| C. 3D | `src/three/`, model tools, their docs | Stage 4 |
| D. Comments and presenting | `src/shell/`, `lab/comments*`, their docs | Stages 5 and 6 |
| E. Live models | `src/live/`, their docs | Values a presenter can drag, answered by calculation |

## Queue after the running tracks

In this order. One starts when a worker is free; nothing here may delay a fix to something that already exists.

1. **One continuous zoom.** Pack to cell is done (`buildJourney`), and so is a neutral car (`buildCar`). Left: join them, so the camera flies from the car to one cell without a cut.
2. **Failure and what-if scenes.** Heat spreading from one cell to its neighbours, with and without a barrier, calculated with the live models. Done: `simulateSpread`, see `docs/live.md`.
3. **Side by side.** The same 3D model twice with one camera: two designs, or before and after, with a draggable divider.
4. **Video export** (`lab video`) with frame-exact motion, and **narration**: one audio file per slide or step, steps timed to it. Done, see `docs/cli.md`.
5. **Deck review** (`lab review <deck>`): one contact sheet and one report over the whole deck: story order, repeated layouts, text size, colour use, unlabelled numbers, missing sources, talk length from the notes.
6. **Readable version**: the same deck as a page to scroll through, with the notes as text. For people who missed the talk.
7. **Model on your own phone**: a QR code opens one 3D model alone, light enough for a phone.
8. **History**: earlier pictures of a slide next to the current one, and bringing one slide back.
9. **Phone as remote**: next, back, notes, timer, laser. Built (`lab present`, see `docs/presenting.md`); to be tried on a real tablet and phone.
10. **Smaller download**: load the refrigerant and steam tables and the 3D models only when a slide needs them.
11. **Audience questions**: a poll or a guess ("how hot does it get?") answered on phones and shown on the slide. Needs a small server, so last.

### Final review

After the last merge the orchestrator does the integration and a full review itself, not through a worker: reads all the code,
removes duplicates between tracks, makes the docs match the code, opens every sample slide at every step, and compares the
exported PDF page by page. The baseline is tagged `v0.1.0` only after that.

## Scope rule

SlideLab is a general tool and will be open source. Nothing about a particular university, course, team or person belongs in this
repo: not in code, samples, docs or commit messages. Needs of one project become either a **general** feature here
(a people table, a link card with QR code, a reference list) or a component in that project's own deck folder.
