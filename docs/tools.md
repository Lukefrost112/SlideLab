# Helper scripts

In `tools/`. None is needed to make a deck; they help when several people or agents work on one computer, and when a site is put online. Each prints how to use it when started without arguments, or has it in its first lines.

| Script | What it does |
|---|---|
| `tools/run-heavy <command>` | Runs test browsers and builds one at a time, only when enough memory is free (Linux). Put it before `npx lab inspect`, `video`, `export` when others work on the same computer. |
| `tools/peak <command>` | Says how much memory the test browser used at most, and how long it took. A 3D slide should stay near 1 GB and 25 s. |
| `tools/contact-sheet.mjs` | Puts many pictures on one sheet: all steps of a deck, or frames of a video. |
| `tools/walk-site.mjs` | Opens the tour of a running site as a laptop and as a phone, clicks every number and prints the problems. |
| `tools/add-to-tour.py` | Adds a slide to the tour and renumbers its files. |
| `tools/update-pages` | Builds the site from the committed main branch, tests it, stops if private text got in, and pushes it to a GitHub Pages folder. The folder and the address are settings, not in the file. |
