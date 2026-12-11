# 26 Progressive web app

Status: ready. Roadmap items: PWA Support, PWA Install Check.

Phase: 6, Hardening and demo readiness.

**The base PWA (manifest, icons, app-shell-only service worker, Android installability) is Phase 0 scope.** This spec covers what remains: the update prompt, the install menu item, offline behavior, and the recorded Android install check in Phase 6.

## Goal

The app can be installed on a phone and launches like an app, with a service worker that caches only the app shell. Offline use is not a goal.

## Depends on

- 01 App shell, 02 Design system (theme colors).

## In scope

1. **Plugin and mode.** Configure `vite-plugin-pwa`. The service worker is **disabled in development** and whenever mock data is on, so it never conflicts with MSW's own worker.
2. **Manifest.** Name and short name from `APP_NAME` ("Parlot"), start URL `/`, standalone display, background color and theme color from the design tokens, and a generic icon set: 192 and 512 px plus a maskable icon. Icons are generic (no mascot) and original.
3. **Theme color.** Two `theme-color` meta tags with `prefers-color-scheme` media queries so the browser chrome matches both themes; the in-app theme toggle also updates it.
4. **Apple meta.** `apple-touch-icon` and the tags iOS needs to add to the home screen with correct title and status bar style.
5. **Caching.** The service worker precaches the built app shell assets only. It never caches `/api` responses or any user data, and uses network-first for navigations with the shell as the fallback. Deep links work after install.
6. **Updates.** When a new version is available a small, non-blocking prompt ("A new version is ready") offers **Refresh**; it never reloads mid-task on its own.
7. **Offline behavior.** If the network is down, the shell opens and data screens show their normal network error states (04, 27); no special offline mode.
8. **Install entry.** A discreet **Install app** item in the account menu (03) appears only when the browser offers installation and disappears after install; no pop-ups or banners.
9. **Security.** The worker scope is `/`; nothing sensitive is stored; logging out leaves no user data in any cache.

### Install check (human checkpoint, recorded in the implementation notes)

10. - Production build served over HTTPS passes the browser's installability checks.
    - On Android Chrome the app offers installation, installs, launches standalone, shows the correct icon and name, and the status bar color matches in light and dark.
    - Deep links open correctly after installing; after an update the refresh prompt works.
    - Lighthouse PWA audit results are recorded.

### Tests

11. - Manifest values come from constants and tokens; required icons exist.
    - The service worker's precache list contains no `/api` routes and the runtime caching rules exclude them.
    - Update prompt appears when a waiting worker exists and does not reload without consent.
    - Install item shows only when the install event was captured.
    - Worker registration is skipped in dev and with mocks on.

## Out of scope

- Offline reading, background sync, push notifications, share targets.
- Custom splash screens beyond what the manifest provides.
- App store listings.

## Decisions and assumptions

- Offline use is a documented non-goal, so only the shell is cached.
- The service worker is off with mocks to avoid worker conflicts.

## Acceptance criteria

- The install check list above passes on a real Android device with evidence recorded; no API data is ever cached.
- Typecheck, lint, and tests pass.
