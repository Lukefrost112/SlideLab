# Command line

`npx lab help` lists every command. A running dev server of the same folder (`npx lab dev`) is reused; otherwise a temporary one is
started and stopped. `--gpu off` renders 3D in software.

| Command | What |
|---|---|
| `dev [--port n]` | the dev server; comments and presenting tools only work here (comments) or anywhere (presenting) |
| `list` | decks, slides, steps, and which slides are claimed |
| `inspect <slide>[@step] [--all-steps]` | picture, element list with source lines, rule check |
| `export <deck>` | the PDF, checked page by page |
| `video <deck> [--out f.mp4] [--fps 60] [--size 1080p] [--hold 2.5] [--slides a,b] [--from s[@step]] [--to s[@step]]` | the deck as an MP4, with your voice if `audio/` has it. Needs ffmpeg |
| `stills <deck> [--slides a,b] [--quality 82]` | the 3D picture of every step as `decks/<deck>/stills/<slide>.<step>.webp`: what a browser without WebGL shows in place of the model (a weak laptop on `lab review`). Needs WebGL itself. Guide: `docs/three.md` |
| `present <deck> [--lan] [--port n]` | show a built copy of the deck from a small server of its own; a paired tablet or phone steers it and draws. Loopback unless `--lan`. Guide: `docs/presenting.md` |
| `review start <deck> [--tunnel]`, `review stop`, `review status` | the deck behind a password for somebody on another computer: they comment, edits show by themselves. This computer only unless `--tunnel`. Guide: `docs/review.md` |
| `build <deck...>`, `site` | static sites; they carry no comment tools and no local paths |
| `new slide <deck> <name>`, `new deck <name>` | scaffolds |
| `claim <slide>`, `release <slide>` | say which slide you are editing |
| `comments [--deck d] [--all] [--json]` | what people asked for: words, file and line, step, picture. No server needed |
| `comments done\|reply\|reopen\|wontfix <id> "text"` | answer a comment; `--as name` sets who you are (default `$LAB_AGENT`, then `$USER`) |
| `comments watch [--deck d]` | prints new comments and people's replies as they arrive |

Details of comments: `docs/commenting.md`.

## `lab video`

`npx lab video <deck>` writes `exports/<deck>.mp4`: H.264, yuv420p, faststart, 1920x1080 at 60 fps by default.

- **Frames are exact.** Each picture is taken after moving the manual clock to that frame, so motion, transitions and 3D camera moves are the same on a slow machine as on a fast one. Only things driven by the lab clock move; the rules in AGENTS.md already say that is all a slide may use.
- **A step plays its motion to the end, then holds.** The hold is `--hold` seconds (default 2.5), or the value for that step in `decks/<deck>/video.json`, or, with sound, as long as the sound.
- **Still pictures are not taken again.** While nothing moves and two pictures in a row were identical, the same picture is written again, so a 20 minute talk costs only the minutes in which something moves (about 10 to 15 pictures a second are taken at 1080p).
- **Options.** `--fps 30`, `--size 480p|720p|1080p|1440p|2160p`, `--slides a,b` (only those slides, in deck order), `--from slide[@step]` and `--to slide[@step]` (a part, both included), `--out file.mp4`, `--gpu off`. Progress and an estimate print every two seconds. The file is written under a temporary name and renamed when it is complete, so a failed run never leaves a broken file.
- **ffmpeg** is not installed by SlideLab. It is found in `SLIDELAB_FFMPEG`, then `ffmpeg` on the PATH, then `ffmpeg.exe` on the PATH (WSL), then the winget copy under `/mnt/c/Users/*/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg*`. A Windows ffmpeg gets its file names through `wslpath -w`. If none is found the command says how to install one (`pacman -S ffmpeg`, `apt install ffmpeg`, `brew install ffmpeg`, `winget install Gyan.FFmpeg`).

### Sound and timing

```
decks/<deck>/audio/<slide>.m4a|mp3|wav|aac|ogg|opus|flac      one file for the whole slide
decks/<deck>/audio/<slide>.<step>.<ext>                        one file per step
decks/<deck>/video.json                                        optional
```

- A file per step: the step lasts as long as its sound, which starts on the first frame of the step (within one frame, 1/60 s). If the step's motion is longer than the sound, the step is as long as the motion and the command warns.
- A file per slide: it starts with the first step of the slide. Its length is shared out among the steps: evenly, or in the proportions of the numbers in `video.json` if it has a number for every step of that slide. A slide has either a file for the slide or files for steps, not both.
- Without sound the numbers in `video.json` are seconds of hold after the motion.
- The first step of a slide includes the slide's transition, so the sound starts with the transition.

```json
{ "hold": 3, "steps": { "intro": 5, "numbers": { "first": 2, "second": 4, "third": 8 } } }
```

`hold` is the default hold; `steps.<slide>` is a number (every step of that slide) or an object by step id. Unknown keys and wrong numbers are errors that say what to change.

### What is inside

`window.__lab.play(slide, step, fresh)` shows a step without settling it (the motion is still to come) and `window.__lab.frame(ms)` moves the clock, draws, and returns when the motion ends and whether something loops for ever (`clock.quiet()`). `lab video` is the only caller. Test: `node tests/video.e2e.ts` (makes a tiny deck with generated tones; skips when there is no ffmpeg).
