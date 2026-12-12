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

## Not built

Magnifier, `--with-ink` for export (strokes are never in exports), History, Video, `lab status`.
