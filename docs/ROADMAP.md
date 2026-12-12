# Roadmap

Each stage ends with: QA by an agent that did not write it, export checked, pushed, tagged `stage-N`.

| Stage | What | Status |
|---|---|---|
| 1 | Skeleton, clock, steps, `inspect`, PDF export | built |
| 2 | Components, theme tokens, component docs, hosted build | built |
| 3 | Effects, transitions, sample deck art direction | effects built, sample deck in progress |
| 4 | 3D: named parts, states, exploded view, section cut, temperature map, flow, labels | in progress |
| 5 | Design comments: click, type, agent gets it. Claims, history, restore | |
| 6 | Presenting: presenter window, laser, pen, spotlight, video render | |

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

### Final review

After the last merge the orchestrator does the integration and a full review itself, not through a worker: reads all the code,
removes duplicates between tracks, makes the docs match the code, opens every sample slide at every step, and compares the
exported PDF page by page. The baseline is tagged `v0.1.0` only after that.

## Scope rule

SlideLab is a general tool and will be open source. Nothing about a particular university, course, team or person belongs in this
repo: not in code, samples, docs or commit messages. Needs of one project become either a **general** feature here
(a people table, a link card with QR code, a reference list) or a component in that project's own deck folder.
