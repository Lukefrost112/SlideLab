# Command line

`npx lab help` lists every command. A running dev server of the same folder (`npx lab dev`) is reused; otherwise a temporary one is
started and stopped. `--gpu off` renders 3D in software.

| Command | What |
|---|---|
| `dev [--port n]` | the dev server; comments and presenting tools only work here (comments) or anywhere (presenting) |
| `list` | decks, slides, steps, and which slides are claimed |
| `inspect <slide>[@step] [--all-steps]` | picture, element list with source lines, rule check |
| `export <deck>` | the PDF, checked page by page |
| `build <deck...>`, `site` | static sites; they carry no comment tools and no local paths |
| `new slide <deck> <name>`, `new deck <name>` | scaffolds |
| `claim <slide>`, `release <slide>` | say which slide you are editing |
| `comments [--deck d] [--all] [--json]` | what people asked for: words, file and line, step, picture. No server needed |
| `comments done\|reply\|reopen\|wontfix <id> "text"` | answer a comment; `--as name` sets who you are (default `$LAB_AGENT`, then `$USER`) |
| `comments watch [--deck d]` | prints new comments and people's replies as they arrive |

Details of comments: `docs/commenting.md`.
