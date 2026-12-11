# Frontend Roadmap

Grouped by the project phases. Find the spec for any item through the index in `.specs/frontend/README.md`. Specs usually live in `.specs/frontend/phase-<n>/` for the item's own phase, but a split-phase item can have its spec in a later phase folder. For example, the Phase 0 Typed API Client is detailed in `phase-1/04-api-client-and-mocks.md`, which covers both its Phase 0 and Phase 1 parts. Phase 0 is already underway, so its items are refinements of existing Phase 0 scope.

## Phase 0: Foundations and app shell (underway)

- [ ] App Shell: Vite, React Router, TanStack Query, dev proxy to the API, not-found page
- [ ] Design System: Tailwind tokens, Inter and Literata fonts, shadcn/ui component set
- [ ] Theme Toggle: System, light, and dark modes, persisted and applied before first paint
- [ ] Responsive Layout: Bottom tab bar on mobile, sidebar on desktop, shared content container
- [ ] Typed API Client: Fetch wrapper that validates every response against its schema and returns a result object
- [ ] API Status Card: Home view of API health with loading, ok, down, and invalid states
- [ ] PWA Support: Manifest, icons, and an app-shell service worker
- [ ] Test Harness: Vitest, Testing Library, and MSW

## Phase 1: Accounts and AI access

- [ ] Mock Data Layer: Browser MSW, fixtures, simulated slow and error conditions, and typed query hooks
- [ ] User Authentication Pages: Invite acceptance, login with email and password, and logout (invite-only; sessions are server-set cookies)
- [ ] Session and Route Guards: Current-user query, redirect to login, and admin-only navigation hiding
- [ ] User Profile Page: Edit display name and timezone
- [ ] AI Access Settings: Bring-your-own provider keys (last four characters only), replace and delete, and a "Test AI access" button with typed errors
- [ ] Admin Users Page: User table, invite dialog showing the link once, enable/disable with confirmation, role, shared-key switch, and monthly budget
- [ ] Admin Usage Page: Date range, group by user, feature, or model, with cost bars

## Phase 2: Placement and reviews

- [ ] Language Onboarding: Language cards, enrollment, and "Add a language"
- [ ] Placement Test: Intro, word-by-word answers with keyboard shortcuts, CEFR band stepper, and result screen
- [ ] Today Page: Per-language due counts, start review, and placement prompts
- [ ] Daily Review Page: Flashcard session with reveal, Again/Hard/Good/Easy rating, keyboard shortcuts, and summary
- [ ] Learner Progress Page: Counts by status, estimated known words, and a 7-day review chart (the stats part of the profile)
- [ ] Language Switcher: Active language control for learners with several enrolled languages

## Phase 3: Content library and reader

- [ ] Library Page: Recommended and Recent tabs, article cards with known-percentage and new-word pills, empty state
- [ ] URL Ingest Modal: Add a web page by link or pasted text, with validation, processing state, and typed errors
- [ ] Feeds Page: Add, refresh, and remove RSS feeds, with last fetch and last error shown
- [ ] Reader Page: Token rendering with word status styles, sticky known-words meter, and accessible labels
- [ ] Reader Word Popover: Lemma, part of speech, gloss, and "Add to my reviews" that updates every occurrence
- [ ] Reader Keyboard Navigation: Arrow keys between unknown words
- [ ] Similar Articles and Delete: End-of-article suggestions and article removal

## Phase 4: Exercises and feedback

- [ ] Exercise Player: One exercise at a time with progress bar and cloze, multiple choice, short answer, and translation renderers
- [ ] Accent Helper: Per-language character buttons that insert at the cursor
- [ ] Feedback Panel: Verdict, corrected answer, explanation, and session summary
- [ ] Practice This Article: Entry point from the reader, with a "New set" action
- [ ] Review Mode Switch: Flashcards or in-context, remembered per language
- [ ] AI Unavailable States: Missing key and budget reached messaging, with flashcards still usable

## Phase 5: Curriculum, lessons, and gamification

- [ ] Lessons Page: Visual learning path of units with locked, available, and completed states and CEFR labels, plus a Today lesson card
- [ ] Lesson Player: Dialogue view, short reader, exercises, and completion screen
- [ ] Word Order and Match Exercises: Tap-to-build sentence and tap-to-pair, keyboard accessible
- [ ] Gamification UI: XP chip, streak counter with freezes, level badge, and reduced-motion-safe celebrations
- [ ] Gamification Settings: Per-language switch in Settings
- [ ] Lorito Mascot: Original SVG parrot with short encouraging lines
- [ ] Admin Curriculum Page: Generate drafts per language, review units and validation issues, and publish

## Phase 6: Hardening and demo readiness

- [ ] Loading, Empty, and Error States: Skeletons and messaging on every screen, including rate limiting
- [ ] Accessibility Pass: axe checks in component tests, focus management, and visible focus rings
- [ ] Responsive QA: Verify every screen from 320 px to 1440 px
- [ ] Performance: Route-level code splitting and bundle size and load time measurements
- [ ] Copy Review: Consistent tone across all screens
- [ ] PWA Install Check: Update prompt, install menu item, and install and launch on Android in both themes

## After the hackathon phases (not in the current plan)

- [ ] Leaderboard Page: Opt-in, aggregate-only rankings by display name and counts (XP, streak, words known, reviews); needs a backend data-isolation exception and a phase assignment first
