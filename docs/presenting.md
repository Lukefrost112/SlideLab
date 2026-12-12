# Presenting

Everything here works in the dev server and in a built site. Nothing here is drawn in `?mode=still`, so inspect, export and thumbnails never contain it.

## Keys (press `?` in the deck to see them)

| Key | Does |
|---|---|
| arrows, space, enter, page keys, backspace | step through the deck (unchanged) |
| `g` | go to a slide by number or by words from its title |
| `o`, `f`, `m` | overview, full screen, less motion (unchanged) |
| `p` | open the presenter window |
| `l` / `s` | laser pointer / spotlight |
| `d` / `h` / `e` | pen / highlighter / eraser (touch a stroke to remove it) |
| `1` to `5` | colour |
| `Ctrl+Z` | undo the last stroke, eraser removal or clear (of this window's session) |
| `x` | clear the strokes of this step |
| `b` or `.` | black screen |
| `Esc` | closes help, the jump box, the black screen, then the tool |
| `c`, `Shift+C` | comments (dev server only) |

A tool that is on takes the mouse. Turn it off (`Esc`, or its key again) and the slide, including its 3D parts (drag, wheel, hover, `0`), gets the mouse back. The tool bar shows when the pointer is near the bottom edge. Buttons are 44 px.

Pen strokes belong to the slide and step they were drawn on: they are gone on the next step and back when you return. They are kept in the browser (`localStorage`, `slidelab.ink.<deck>`) so a reload keeps them.

## Presenter window

Press `p` in the audience window (or open `?presenter` with the same `#/deck/slide/step`). It shows this step and the next one as real slides (3D scenes are a cheap placeholder there, no second WebGL scene), the notes of the step and of the slide in large type, the time spent, the time of day, the time on this slide against an equal share of the planned talk length (type minutes in "Talk"), and a jump box. Pen, laser and the rest can be used on its picture and appear in the audience window. Only the presenter window steers the audience window: a second ordinary tab of the same deck never moves the show (close it all the same, because the presenter window follows every tab).

The two windows follow each other through a `BroadcastChannel` and keep their own address, so reloading either returns to the same place and then follows again. Closing one never stops the other. The clock starts with the first move (or "Start"), does not count gaps longer than 20 s (a sleeping laptop), and waits for a click after a reload. The overview shows "Continue where you left off" after a crash or a closed window (`slidelab.resume.<deck>`).

## Recording with a screen recorder

Open `http://localhost:5173/?record#/<deck>/<slide>/<step>` (or the same on a built site), press `f` for full screen, start the recorder, step with the arrow keys or a clicker. In this mode there is no tool bar, no help, no touch buttons, no comment pins and the cursor is always hidden, except that the laser (`l`) still works if you want a pointer in the video. Keys work as usual, so `d` draws and `b` blacks out if you need them. For a recording with the presenter window on a second screen, open `?presenter` there and keep the recorder on the audience window.

## Record your voice, get a video

You can turn a deck into a finished video with your voice on it, without recording the screen.

1. Write the deck and check it (`npx lab inspect`).
2. Read each slide aloud into any recorder (a phone is fine) and save one file per slide in `decks/<deck>/audio/`, named after the slide: `intro.m4a`, `numbers.mp3`, `results.wav`. Slide names are the file names in `slides/` without the number and `.tsx`: `020-numbers.tsx` is `numbers`. If a slide has several steps and you want the picture to change at a particular word, record the steps separately: `numbers.first.m4a`, `numbers.second.m4a`.
3. If you recorded a slide in one go, the steps share its time evenly. To choose, write `decks/<deck>/video.json`: `{ "steps": { "numbers": { "first": 1, "second": 2, "third": 4 } } }` gives the third step four sevenths of the sound.
4. Run `npx lab video <deck>`. It makes `exports/<deck>.mp4`. Try `--size 720p --fps 30` first for a quick look, and `--from numbers --to results` to redo only a part.
5. A slide without sound holds for 2.5 seconds after its motion (`--hold 4` changes that).

You need ffmpeg installed once (the command tells you how if it is missing). The picture is made by moving the lab clock frame by frame, so it is smooth even if the computer is slow; it can take a few minutes for a long talk. Everything about the command is in `docs/cli.md`.

## Not built

Magnifier, `--with-ink` for export (strokes are never in exports; they are not in the video either), History, `lab status`.
