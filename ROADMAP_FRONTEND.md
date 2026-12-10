# Frontend Roadmap

## Foundation

- [ ] App Shell: Vite, React Router, TanStack Query, dev proxy to the API, not-found page
- [ ] Design System: Tailwind tokens, Inter and Literata fonts, shadcn/ui component set
- [ ] Theme Toggle: System, light, and dark modes, persisted and applied before first paint
- [ ] Responsive Layout: Bottom tab bar on mobile, sidebar on desktop, shared content container
- [ ] Typed API Client: Fetch wrapper that validates every response against the shared contract schemas and returns a result object
- [ ] Test Harness: Vitest, Testing Library, and MSW handlers built from contract fixtures
- [ ] PWA Support: Manifest, icons, and an app-shell service worker
- [ ] API Status Card: Home view of API health with loading, ok, down, and invalid states

## Accounts and Settings

- [ ] User Authentication Pages: Invite acceptance, login with email and password, and logout (invite-only; sessions are server-set cookies)
- [ ] Session and Route Guards: Current-user query, redirect to login, and admin-only navigation hiding
- [ ] User Profile Page: Edit display name and timezone
- [ ] AI Access Settings: Bring-your-own provider keys (last four characters only), replace and delete, and a "Test AI access" button with typed errors
- [ ] Gamification Settings: Per-language toggle

## Onboarding and Review

- [ ] Language Onboarding: Language cards, enrollment, and "Add a language"
- [ ] Placement Test: Intro, word batches with keyboard answers, progress indicator, and result screen
- [ ] Today Page: Per-language due counts, start review, next lesson, and gamification summary
- [ ] Daily Review Page: Flashcard session with reveal, Again/Hard/Good/Easy rating, keyboard shortcuts, and summary
- [ ] Review Mode Switch: Flashcards or in-context, remembered per language
- [ ] Learner Progress Page: Counts by status, estimated known words, and a 7-day review chart (the stats part of the profile)
- [ ] Language Switcher: Navigation control for learners with several enrolled languages

## Content and Reading

- [ ] URL Ingest Modal: Add a web page by link or pasted text, with validation, processing state, and typed errors
- [ ] Library Page: Recommended and Recent tabs, article cards with known-percentage and new-word pills, empty state
- [ ] Feeds Page: Add, refresh, and remove RSS feeds, with last fetch and last error shown
- [ ] Reader Page: Token rendering with word status styles, sticky known-words meter, and accessible labels
- [ ] Reader Word Popover: Lemma, part of speech, gloss, and "Add to my reviews" that updates every occurrence
- [ ] Reader Keyboard Navigation: Arrow keys between unknown words
- [ ] Similar Articles and Delete: End-of-article suggestions and article removal

## Practice

- [ ] Exercise Player: One exercise at a time with progress bar and cloze, multiple choice, short answer, and translation renderers
- [ ] Accent Helper: Per-language character buttons that insert at the cursor
- [ ] Feedback Panel: Verdict, corrected answer, explanation, and session summary
- [ ] Practice This Article: Entry point from the reader, with a "New set" action
- [ ] AI Unavailable States: Missing key and budget reached messaging, with flashcards still usable

## Lessons and Gamification

- [ ] Lessons Page: Visual learning path of units with locked, available, and completed states and CEFR labels
- [ ] Lesson Player: Dialogue view, short reader, exercises, and completion screen
- [ ] Word Order and Match Exercises: Tap-to-build sentence and tap-to-pair, keyboard accessible
- [ ] Gamification UI: XP chip, streak counter with freezes, level badge, and reduced-motion-safe celebrations
- [ ] Lorito Mascot: Original SVG parrot with short encouraging lines
- [ ] Leaderboard Page: Streaks, words, and other summaries for all users (unscheduled: no backend support exists yet, and it needs an opt-in, display-name-only design that respects data isolation)

## Admin

- [ ] Admin Users Page: User table, invite dialog showing the link once, enable/disable with confirmation, role, shared-key switch, and monthly budget
- [ ] Admin Usage Page: Date range, group by user, feature, or model, with cost bars
- [ ] Admin Curriculum Page: Generate drafts per language, review units and validation issues, and publish

## Quality

- [ ] Loading, Empty, and Error States: Skeletons and messaging on every screen, including rate limiting
- [ ] Accessibility Pass: axe checks in component tests, focus management, and visible focus rings
- [ ] Responsive QA: Verify every screen from 320 px to 1440 px
- [ ] Performance: Route-level code splitting and bundle size and load time measurements
- [ ] Copy Review: Consistent tone across all screens
- [ ] PWA Install Check: Install and launch on Android, icon and theme color in both themes
