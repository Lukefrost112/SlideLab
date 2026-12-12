# SlideLab

Slides written by AI agents, presented by people. Web-based, with real 3D, and a PDF export that checks itself.

```bash
npm install
npx playwright install chromium   # once, for inspect and export
npm run dev                       # open the printed address
```

Arch Linux also needs: `sudo pacman -S --needed at-spi2-core libxcomposite libxdamage poppler`
(Debian/Ubuntu: `npx playwright install-deps chromium` and `sudo apt install poppler-utils`).

- Agents start at [AGENTS.md](AGENTS.md).
- Progress is in [docs/ROADMAP.md](docs/ROADMAP.md).
