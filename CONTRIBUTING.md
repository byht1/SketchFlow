# Contributing to SketchFlow

Thank you for helping. Small, focused pull requests are easiest to review.

## Setup

1. Install Node.js 20 or newer (CI uses Node 22 and 24).
2. Clone the repository and run `npm ci`.
3. Run `npm run dev` and open the printed URL: the landing page is at `/`, the
   editor at `/app/`.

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
| `npm run check:dist` | verify `dist/`: pages, worker, all local URLs     |
| `npm run og`         | regenerate `public/og.png` (commit the result)    |
| `npm run fixtures`   | regenerate synthetic stroke fixtures              |

## Code style

- TypeScript strict mode. Prettier formats the code (`npx prettier --check .`).
- Keep `geometry`, `input` helpers, `recognition`, `model`, `layout`, `export`
  and `storage` pure: no React, no DOM unless a function says "browser only".
  Put logic there and keep `ui` and `render` thin.
- Never mutate a `Diagram`: every op returns a new one (and the same object for
  a no-op, so history skips it).
- User-facing text (including `aria-label`, `title` and error messages) goes
  through `t()` from `useT()`. See [Translations](#translations).
- Colours go through `--sf-*` variables in `src/ui/tokens.css`, never literal
  values in components. Add a new token to both `:root` and
  `:root[data-theme='dark']`. Exports use `SVG_COLORS`, not CSS variables.
  User colours (`style` on elements) are the exception: they are data, stored
  as `#rrggbb` or `#rrggbbaa` (see `src/model/color.ts`) and drawn inline. Presets live in `src/ui/palette.ts` and must
  pass `tests/ui/contrast.test.ts` in both themes.
- A new shape kind goes into `SHAPE_KINDS` (`src/model/shapeKinds.ts`). The type
  checker then points at every place that needs it: geometry, `shapeSvg`,
  `STANDARD_SIZE`, draw.io and Mermaid exports, the library icon and its name.
- Do not load anything from a CDN: the app must work offline.

## Translations

Dictionaries live in `src/ui/locales/` (`en.ts` is the reference, plus `de.ts`
and `uk.ts`).

1. Add a new key to **every** dictionary in the same change. The parity test in
   `tests/ui/i18n.test.ts` fails on a missing or extra key, an empty value, or a
   `{placeholder}` that differs from English.
2. Use `{name}` for values: `t('openErrorTooLarge', { max: 20 })`.
3. Keep toolbar labels short: German runs long, and the toolbar must still wrap
   cleanly on a narrow window. Put details in the `…Title` tooltip key.
4. Use the platform's own UI words (German: Rückgängig, Wiederholen, Öffnen,
   Speichern; Ukrainian: Скасувати, Повторити, Відкрити, Зберегти).
5. Store message keys, not translated text, in state (see `src/ui/notice.ts`),
   so the text follows a language switch.

The landing page has its own dictionaries in `src/landing/locales/` with the
same rules; `tests/landing/i18n.test.ts` checks them. To show a new feature on
the landing page, add its title and text keys there and one entry to
`FEATURES` in `src/landing/content.ts`. If the sample labels change, run
`npm run og`.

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
- [ ] New behaviour has tests; new UI strings exist in `en`, `de` and `uk`.
- [ ] For UI changes: checked in the light and the dark theme.
- [ ] No new runtime dependency without a reason in the PR description.
- [ ] The README is updated if you changed shortcuts, formats or scripts.
- [ ] For UI changes: a screenshot or a short GIF.
