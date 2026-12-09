# Phase 0b App shell

Goal: An installable PWA shell with the design system, responsive layout, theme switching, and a live API health view, deployed alongside the API.

Depends on: Phase 0a workspace scaffold pull request merged into `phase/0` (pnpm workspace, `tsconfig.base.json`, lint and format config, check gate, `packages/contracts` with `HealthResponse`).

Track: B (experience). Branches `phase/0b-<topic>` from `phase/0`.

## In scope

1. `apps/web` with Vite, React, TypeScript strict, React Router, TanStack Query; dev server proxy for `/api` to port 3001; build output `apps/web/dist`.
2. Design system per design.md Visual identity:
   - Tailwind CSS with `tokens.css` defining light and dark color variables, mapped into the Tailwind theme.
   - Inter and Literata via Fontsource, with the type scale from design.md.
   - shadcn/ui initialized into `src/components/ui/` with: button, card, input, textarea, label, dialog, popover, toast, tabs, badge, progress, switch, dropdown menu, table, skeleton.
   - Theme toggle (system, light, dark) persisted in `localStorage`, applied before first paint.
3. Layout shell per design.md Components and responsive strategy: bottom tab bar below `md`, left sidebar from `lg`, content container, `APP_NAME` constant. Navigation shows only Home in this phase.
4. Typed API client `src/lib/api.ts`: fetch wrapper with credentials, JSON only, parsing every response with its contracts schema and returning a `Result`.
5. Home page showing the app name and an API status card fed by `GET /api/health` (states: loading, ok, database down, unreachable, invalid response).
6. Not-found page.
7. PWA: `vite-plugin-pwa` manifest (name, short name, theme color, generic icon set in 192 and 512 px plus maskable; no mascot), service worker caching the app shell only.
8. Tests (Vitest, Testing Library, MSW):
   - Status card renders each state, including a response that fails schema validation.
   - Layout renders the bottom tab bar below `md` and the sidebar from `lg` (matchMedia stub).
   - Theme toggle switches and persists.
   - API client returns `validation_error` for a malformed payload.

## Out of scope

- Any route other than Home and not-found; login and auth screens (Phase 1b).
- Files outside `apps/web/`.

## Acceptance criteria

- `pnpm check` passes.
- The tests listed in scope exist and pass inside the check gate.
- On the Vercel preview of `phase/0`, the shell loads, the status card shows ok, deep links fall back to the SPA, and Chrome on Android offers installation.
- Both themes meet WCAG AA contrast for body text and buttons (verified with a contrast checker; numbers recorded in the report).
- The phase report is written to `.specs/language-learning-app/reports/phase-0b-app-shell.md` (contents defined in AGENTS.md).
- `STATUS.md` marks the phase `complete`.
