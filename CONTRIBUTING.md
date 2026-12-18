# Contributing to SketchFlow

Thank you for helping. Small, focused pull requests are easiest to review.

## Setup

1. Install Node.js 20 or newer (CI uses Node 22 and 24).
2. Clone the repository and run `npm ci`.
3. Run `npm run dev` and open the printed URL.

## Scripts

| Script               | What it does                                      |
| -------------------- | ------------------------------------------------- |
| `npm run dev`        | Vite dev server with hot reload                   |
| `npm test`           | all unit tests once (Vitest)                      |
| `npm run test:watch` | tests in watch mode                               |
| `npm run lint`       | ESLint                                            |
| `npm run typecheck`  | TypeScript, no output                             |
| `npm run format`     | Prettier, write                                   |
| `npm run build`      | type check and production build into `dist/`      |
| `npm run preview`    | serve `dist/` (the service worker runs only here) |
| `npm run fixtures`   | regenerate synthetic stroke fixtures              |

## Code style

- TypeScript strict mode. Prettier formats the code (`npx prettier --check .`).
- Keep `geometry`, `input` helpers, `recognition`, `model`, `layout`, `export`
  and `storage` pure: no React, no DOM unless a function says "browser only".
  Put logic there and keep `ui` and `render` thin.
- Never mutate a `Diagram`: every op returns a new one (and the same object for
  a no-op, so history skips it).
- User-facing text goes through `t()` in `src/ui/i18n.ts`, with both `en` and
  `uk` entries (a test checks that the keys match).
- Do not load anything from a CDN: the app must work offline.

## Tests

- Write the test first for new behaviour (`tests/<module>/*.test.ts`).
- Tests run in Node. A test that needs a DOM (XML parsing, the App smoke test)
  starts with `// @vitest-environment jsdom`.
- Recognition fixtures live in `tests/fixtures/strokes/*.json`
  (`{ expected, strokes }`). Record real strokes with `?record` in the app URL
  (or Alt+R) and add them; keep synthetic ones reproducible via
  `npm run fixtures`.
- Layout tests run the real ELK (main-thread build) in Node.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/):
`feat(scope): …`, `fix(scope): …`, `test: …`, `docs: …`, `chore: …`, `ci: …`.
The scope is usually a module (`model`, `layout`, `export`, `ui`, …). Keep each
commit buildable.

## Pull request checklist

- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass.
- [ ] `npx prettier --check .` passes.
- [ ] New behaviour has tests; new UI strings exist in `en` and `uk`.
- [ ] No new runtime dependency without a reason in the PR description.
- [ ] The README is updated if you changed shortcuts, formats or scripts.
- [ ] For UI changes: a screenshot or a short GIF.
