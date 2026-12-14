# 21 Gamification UI and settings

Status: ready. Roadmap items: Gamification UI, Gamification Settings.

Phase: 2, Reviews, reading, practice, and lessons (area A · Review and Today).

## Goal

For learners who turn it on, show XP, streaks, freezes, and level in a calm, encouraging way, with small celebrations that respect reduced motion. For everyone else, nothing about gamification appears at all.

## Depends on

- 02 Design system, 03 Responsive layout, 06 Today, 08 Review summary, 17 Exercise summary, 20 Lesson completion, 09 Settings (tabs).

## Background

The backend always accrues XP, streaks, freezes, and level, but it is only displayed when gamification is enabled for the learner's language. State from the backend: enabled, XP, level, today's XP, current and longest streak, and freezes. The frontend displays these and never calculates them. Design tone is warm and never guilt-tripping ("Welcome back", not "You lost your streak").

## In scope

### Settings

1. **Gamification tab.** A third tab in Settings (`/settings/gamification`) listing each enrolled language with a switch to turn gamification on or off for that language, with a short explanation of what it shows. Each switch saves immediately with a pending state and a toast, rolls back on failure, and is operable by keyboard with a clear label including the language.
2. **Default.** Whatever the backend reports; no frontend default.

### Display (only when enabled for the active language)

3. **Gate.** A single `useGamification(lang)` hook and a `<GamificationOnly>` wrapper decide visibility. When disabled, no gamification markup is rendered anywhere (not hidden with CSS).
4. **XP chip.** Current XP total (and today's XP) in a compact chip in the header region (top bar below `lg`, sidebar from `lg`), linking nowhere.
5. **Streak counter.** Current streak in days with a flame-style icon (original geometric icon, not a trademarked one), and freeze indicators: up to two freeze icons, filled for freezes held and outlined for empty slots, with an accessible description ("Streak: 5 days. 1 of 2 freezes available.").
6. **Level badge.** The learner's level as a badge with an accessible name; a small progress hint toward the next level only if the backend supplies it.
7. **Today.** A gamification row on the Today card for the language showing the above, and today's XP. A friendly message on a returning day; no countdown timers or loss warnings.
8. **Summaries.** The review, exercise, and lesson summaries (08, 17, 20) show XP earned in that session when enabled.

### Celebrations

9. **Triggers.** XP gained, streak increased, and level up. Triggered by comparing the learner's gamification state before and after a session (as returned by the backend); the frontend never decides that something was earned.
10. **Presentation.** A brief XP "+N" floating indicator, a streak message, and a level-up dialog or banner. They appear once per event, never block navigation, can be dismissed, and are announced politely to screen readers.
11. **Reduced motion.** With `prefers-reduced-motion`, animations are replaced by static changes with the same information; no flashing or repeated motion at any time.
12. **Tone.** Copy comes from a single copy file in the app's voice; no messages about losing, missing, or falling behind.

### Data

13. **Schemas (local placeholders):** gamification state (enabled, XP, level, today's XP, streak current and longest, freezes) and the toggle request.
14. **Hooks:** `useGamification(lang)`, `useToggleGamification(lang)`; sessions that can earn XP refresh gamification state when they end.
15. **Mocks:** disabled, new learner, active streak with freezes, level-up crossing, day with no activity, a returning learner; stateful so sessions award XP in the mock.

### Tests

16. - With gamification off, none of the gamification markup exists on Today, headers, or summaries.
    - With it on, XP chip, streak counter with freezes, level badge, and Today row render the backend values with accessible text.
    - Toggle sends the right PATCH per language, shows pending, and rolls back on error.
    - Celebrations appear on a before-and-after XP, streak, and level change, only once, and are dismissible.
    - Reduced motion removes animation while keeping the information.
    - Copy contains no guilt-based wording (checked against the copy file's messages by a simple test list).

## Out of scope

- The Lorito mascot (spec 22).
- Leaderboards, badges beyond level, quests, shop, or notifications.
- Push or email reminders.
- Streak repair purchases.

## Decisions and assumptions

- Gamification is per enrolled language, matching the backend's per-language endpoint.
- Celebration events are inferred from state changes the backend returns, so the frontend stays free of XP rules.
- The streak and freeze icons are original simple shapes.

## Acceptance criteria

- With mocks, a learner turns gamification on for one language, finishes a review session and a lesson, sees XP, streak, level, and celebrations, and sees nothing of it for a language where it is off, with reduced motion honored.
- Typecheck, lint, and tests pass.
