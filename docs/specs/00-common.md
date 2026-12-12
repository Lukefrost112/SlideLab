# Rules for every track

Read `AGENTS.md` and `docs/ARCHITECTURE.md` first. Then your own spec.

- **Own your folders.** Change only what your spec lists. Need something in a shared file? Make the smallest possible edit and list it in your report.
- **Deterministic.** Everything visible is a function of (step, clock time, seed). No `useFrame` deltas, springs with memory, `Date.now`, `Math.random`.
- **Settled.** Every feature has a defined still picture. Write it in its doc.
- **Live and still agree.** Stepping forwards, backwards or jumping ends in the same picture as still mode.
- **General.** Nothing about any real person, school, course or project. Sample content is neutral.
- **Offline.** No CDN, no network at runtime. Static font files only (variable fonts turn into Type 3 in PDFs).
- **Cheap when unused.** Heavy code loads only for decks that use it (dynamic import inside the component is fine if it goes through `trackAsset`).
- **Readable by agents.** Props are few, named in plain words, typed, and have good defaults: the shortest use must already look good.
  A wrong prop value throws an error that names the allowed values.
- **Accessible.** Reduced motion (`prefersReducedMotion()` in `src/core/motion.ts`) turns moves into short fades. Keyboard works. Contrast is at least 4.5:1 for text.

Each track delivers:
1. Code, with an `index.ts` in its folder that exports the public API.
2. A hidden demo deck `decks/demo-<track>/` showing every feature. Used for QA and rating, so it must look good.
3. `docs/<track>.md`: one entry per feature with what it is for, when not to use it, a minimal example that works if pasted, props table,
   what it looks like in the PDF. Short. Agents pay for every line they read.
4. Tests: unit tests for pure logic; `lab inspect` on every step of the demo deck with no errors; `lab export` passes.
