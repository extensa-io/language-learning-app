# Frontend specs

Detail specs for the items in `ROADMAP_FRONTEND.md`. Each spec is one file, written to be implemented later against mock data. The numeric prefix is the suggested build order, not a phase.

Shared decisions for all frontend specs:

- The web app lives in `apps/web`.
- Mock data comes from MSW, running in the browser dev server and in Vitest from one shared set of handlers. A flag switches the browser to the real API.
- Visual identity, component library, and breakpoints follow `.specs/language-learning-app/design.md`.

| # | Spec | Status |
|---|---|---|
| 01 | [App shell](01-app-shell.md) | ready |
| 02 | [Design system](02-design-system.md) | ready |
| 03 | [Responsive layout](03-responsive-layout.md) | ready |
| 04 | [API client and mocks](04-api-client-and-mocks.md) | ready |
| 05 | [Authentication and guards](05-auth-and-guards.md) | ready |
