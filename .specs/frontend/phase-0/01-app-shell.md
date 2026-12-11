# 01 App shell

Status: ready. Roadmap item: App Shell.

Phase: 0, Foundations and app shell (refinements).

**Phase 0 is already underway.** The Phase 0 spec and its tickets already scope this area. Treat this document as detailed requirements to reconcile with those tickets, not as new scope; where they differ (for example mock data handling), raise it with the Phase 0 ticket owners instead of silently changing either.

## Goal

A running, empty web app in `apps/web` that every later frontend ticket builds on: build tooling, routing, server-state provider, dev proxy, and a mock-data layer that works in the browser and in tests. No visual design, no real screens.

## Depends on

The Phase 0 workspace scaffold (root workspace, TypeScript, lint and format configuration, and the `packages/contracts` health/result baseline) merged into `phase/0`. This is the first frontend ticket after that scaffold.

## In scope

1. **Package.** `apps/web` as a pnpm workspace package named `@parlot/web`, TypeScript strict, extending the root `tsconfig.base.json`. Vite with React. Build output in `apps/web/dist`.
2. **Dev server.** Port 5173. `/api` proxied to `http://localhost:3001` (used when mocking is off).
3. **Routing.** React Router data router (`createBrowserRouter`, no loaders yet) with a single route table in one file, and a root error boundary. Routes in this ticket: a placeholder Home at `/` and a not-found catch-all. Deep links must work (the host falls back to `index.html`).
4. **Server state.** TanStack Query provider with a single `QueryClient` created in one place. Sensible defaults: no retry on 4xx, short stale time. No global client-state library.
5. **Mock layer (MSW).**
   - Handlers live in one folder (`src/mocks/handlers/`), grouped by resource, and define behaviour only. Mock data lives in fixtures (see 04), preferably the contract package's validated fixtures.
   - Browser worker starts only in development builds with `VITE_USE_MOCKS=true` (default true in development until the backend exists). Production builds never start it and exclude the mock bootstrap (see 04 item 16a); the dev badge and any sign-in shortcuts are likewise development-only.
   - Vitest uses the same handlers through the Node server entry.
   - Includes a mock `GET /api/health` so Home has something to call.
6. **App constants.** `APP_NAME = "Parlot"` in one constant, used anywhere the name appears (document title included).
7. **Home placeholder.** Shows the app name and the result of `GET /api/health` so the data path (component, query, fetch, mock) is proven end to end. Visual treatment is deliberately minimal here; the API Status Card ticket owns the real design.
8. **Test setup.** Vitest with jsdom, Testing Library, jest-dom matchers, MSW server started and reset per test file. A `renderWithProviders` helper that wraps a component in the router and query provider.
9. **Scripts.** `dev`, `build`, `preview`, `typecheck`, `lint`, `test` in the package. The root gets a `pnpm dev:frontend` script that runs the web app only. Folding it into the root `pnpm dev` (for example with `concurrently`, alongside the API) is deferred until the API exists.
10. **Env handling.** Frontend env vars (`VITE_` prefix only) validated with Zod at startup; the app fails fast with a readable message if invalid. Nothing secret ever goes in the frontend.

## Out of scope

- Tailwind, shadcn/ui, fonts, theme (02 Design system).
- Layout, navigation, responsive behavior (03 Layout).
- The typed API client with schema validation and `Result` handling (04). In this ticket Home may use a plain `fetch`; 04 replaces it.
- PWA manifest and service worker (own ticket).
- Authentication and guards.

## Conventions

- TypeScript strict, no `any`, named exports (default exports only for tool config files and Vercel entrypoints, per AGENTS.md).
- Zod schemas are the type source; derive types with `z.infer`.
- Linting reuses the root ESLint config (typescript-eslint strict type-checked), with React-specific rules added as an override scoped to `apps/web`.
- Files outside `apps/web/` are not touched, except root workspace wiring if the existing config does not already pick up the new package.

## Suggested structure

```
apps/web/
  index.html
  vite.config.ts
  tsconfig.json
  src/
    main.tsx            entry: mock bootstrap, then render
    app.tsx             providers + router
    routes.tsx          the single route table
    env.ts              Zod-validated VITE_ vars
    constants.ts        APP_NAME
    pages/              home.tsx, not-found.tsx
    lib/                query-client.ts
    mocks/
      browser.ts        MSW worker
      server.ts         MSW node server (tests)
      handlers/         one file per resource, plus index.ts
    test/
      setup.ts
      render.tsx        renderWithProviders
```

## Acceptance criteria

- `pnpm dev` serves the app on 5173 with mocks on; Home shows "Parlot" and a health result from the mock handler.
- With `VITE_USE_MOCKS=false`, requests to `/api/*` go to the proxy target (verified in the network tab).
- Visiting an unknown URL shows the not-found page; refreshing on a deep link works in `preview`.
- `pnpm build` succeeds and `pnpm typecheck` and lint pass with zero errors.
- Tests exist and pass for: Home renders the health result from the mock handler; the not-found route renders for an unknown path; invalid env fails with a readable error.
- A new mock handler added in `src/mocks/handlers/` is picked up by both the browser and Vitest with no extra wiring.

## Open questions

None. Resolved: router style (data router, no loaders), root dev script (`pnpm dev:frontend` for now), package name (`@parlot/web`), lint (reuse the root config).
