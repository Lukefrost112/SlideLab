# Design comments

For a person on another computer there is `lab review` (`docs/review.md`): the same tools on a page behind a password.

People point at what should change; the agent gets the words, the file and line, and a picture. Only the dev server has this: a built
site (`lab build`, `lab site`) carries none of it, and neither do inspect, export and thumbnails (they run in still mode).

## For people

Open the deck from the dev server (`npx lab dev`).

| Key | What |
|---|---|
| `c` | comment mode on or off. The pointer outlines what is under it and names it ("Stat in 030-cycle") |
| click | pick it; a box opens beside it. Write, then **Ctrl+Enter** to save |
| click again, or **Alt+wheel** | pick the parent, or back down |
| drag | a free area, for things that are not one element |
| `Shift+C` | the side list: this slide or the whole deck, replies, mark done, reopen |
| Esc | closes an empty box, then leaves the mode. A box with words in it is never thrown away by Esc |

In a 3D scene the click picks the named part. The name is asked once and remembered. Pins show where each comment is; grey ones are done.

Nothing you type is lost: the words are kept in the browser on every keystroke (a changed slide file reloads the page, and the box
comes back with them), and if the server cannot be reached the box stays open and says "Not saved".

## For agents

```
npx lab comments [--deck d] [--all] [--json]    open comments (--all: also done)
npx lab comments done <id> "what you did"       the person sees it at once
npx lab comments reply <id> "your question"     the comment stays open
npx lab comments reopen <id> "why"
npx lab comments wontfix <id> "why not"
npx lab comments watch [--deck d]               prints new comments and replies as they arrive
```

These read and write the files directly, so they work with no server running. An id can be shortened to any unique start.
Each comment prints its words, step, the **file:line** to edit (checked against the file as it is now: it says "moved" or "changed"
when the line is no longer where the person clicked), the component line when the element sits inside a shared component
(`inside:`), the text it shows, its box in stage pixels, the cropped picture (the target framed in pink), and the thread.

## Files

`decks/<deck>/comments/<id>.json`, one per comment, next to the deck (so for a deck outside this repo, in that deck's folder), plus
`<id>.png`. Fields: `id, slide, step, status (open|done|wontfix), author, createdAt, text, target {src, own?, via, box, text, label, part?, area?, line}, point, replies[], screenshot`.
`target.src` is the line in the slide file; `target.own` the line in a shared component when that is somewhere else; `target.via` the component uses.

Safe with several writers: a new comment is created under a fresh name and can never replace another; every later change takes a short
lock on that one file, reads it again, changes it and renames a finished temp file over it; replies are appended. A file that cannot
be read is reported and left alone. Write requests to `POST /__lab/api/comments` must come from the page of the same server and be JSON.
The picture is made after the comment is saved (a headless browser draws the slide as inspect does); if that fails the comment stands.
