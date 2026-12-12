# Track D: comments, presenting, history, video

Owns: `src/shell/` (except `SlideSwitcher.tsx`), `lab/` (except `lab/model.ts`), `decks/demo-present/`, `docs/commenting.md`, `docs/presenting.md`, `docs/cli.md`.

## Design comments (dev server only)
- `c` turns comment mode on. Hovering outlines the element under the pointer and names it ("Stat in 030-cycle"). Click selects; click again or Alt+scroll goes to the parent;
  drag draws a free area; in a 3D scene a click picks the named part. Type, press Ctrl+Enter, done. Author name is asked once and remembered.
- Saved by `POST /__lab/api/comments` as `decks/<deck>/comments/<id>.json` plus a cropped picture: slide, step, text, author, target {src, via, box, text, part}.
  Write requests must come from the same origin.
- Pins on the slide, a side list with open/done, replies. When an agent marks a comment done it changes live and shows the agent's note; a person can reopen it.
- Agents: `lab comments [--deck d] [--all]` prints what is needed to act without opening anything else: words, file and line, crop path, step. `lab comments done <id> "what I did"`,
  `lab comments reply <id> "question"`. `lab comments watch` prints new ones as they arrive.

## Presenting
- `p` opens the presenter window: current and next step, notes for this step, clock, elapsed time against a target per slide, slide jump by number or title. Kept in step with the audience window through BroadcastChannel; either can drive. Survives a reload of either.
- Pointer tools in both windows, drawn in the audience window: `l` laser (glow with a fading tail), `s` spotlight (dims the rest), `z` magnifier, `d` pen, `h` highlighter, `e` eraser, `x` clear, `b` black screen, colours 1 to 5.
  Pen strokes are smooth, pressure-aware, stay with their slide and step, can be undone, and can be exported into the PDF with `lab export --with-ink`.
- Cursor and any UI hide after 2 s without movement. Wake Lock keeps the screen on. `?` lists shortcuts. Remote clickers (PageUp/PageDown) work. Touch works.
- Overview: real thumbnails, search, current slide marked.
- Tools never take the click when off: 3D scenes must still receive drag and hover.

## History
- `lab history <slide>`: commits that touched the slide, with a picture for each if one was made. `lab restore <slide> <commit>` brings back one slide without touching others (and says what it will overwrite).
  `lab save "message"` commits only the deck's files, in whichever git repo the deck lives. Never pushes. `lab diff <slide> [commit]` gives a side-by-side picture.

## Video
- `lab video <deck> [--slides] [--fps 60] [--script timings.json]`: renders frames by moving the manual clock, so it is smooth however slow the computer is. Step lengths from notes, `hold` or the script. MP4 through `ffmpeg-static` (optional dependency; clear message when missing).
  Manual-mode step changes keep the clock running (no reset), and `<video>` elements must be decoded at the right frame before the capture.

## Workers sharing one project
- Claims show in the overview. `lab status`: open comments, claims, uncommitted slides, last export result, in under 20 lines.
