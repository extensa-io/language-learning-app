# 09 Settings: profile and AI access

Status: ready. Roadmap items: User Profile Page, AI Access Settings.

Phase: 1, Accounts and AI access.

## Goal

A settings area where a learner edits their profile and manages how AI features are paid for: their own provider keys or the shared key, with a way to test that it works. Built as tabs so later settings (such as gamification) slot in.

## Depends on

- 02 Design system, 03 Responsive layout (account menu, navigation config), 04 API client and mocks, 05 Authentication and guards.

## Background

AI features (glosses, exercises, grading) need either a bring-your-own key (OpenAI or Anthropic) or the shared key if an admin has enabled it for the learner within a monthly budget. A learner's own key is preferred when both exist. The API never returns a saved key; it returns only the provider and the last four characters. Timezone is a stored account setting the backend uses for the learner's day boundary (daily limits and streaks); the frontend never makes decisions from it.

## In scope

### Structure

1. **Routes.** `/settings` redirects to `/settings/profile`. Tabs: **Profile** (`/settings/profile`) and **AI access** (`/settings/ai`), each directly linkable and keyboard operable. Tabs come from one config array so later specs add tabs without editing the layout.
2. **Navigation.** Settings is marked available in the navigation config (03) and linked from the account menu. The "AI settings" link in the review spec (08) points to `/settings/ai`.
3. **Mobile.** Tabs remain usable at 320 px (scrollable or stacked); forms are single-column.

### Profile tab

4. **Display name.** Editable, required, validated with the local schema (non-empty, trimmed; any length limits come from the backend's messages).
5. **Email.** Shown read-only. No email or password change (not supported by the backend).
6. **Timezone.** Shows the stored timezone as plain text with a **Change** button. Change reveals a searchable list of IANA timezones built from the browser's own list (`Intl.supportedValuesOf`), pre-selected to the current value. Selecting one and saving updates the account. If the stored timezone differs from the browser's, no warning or nag is shown.
7. **First-session detection.** If the account has no stored timezone, the app saves the browser's detected timezone once, silently, early in the first authenticated session. If detection or saving fails, nothing blocks the learner and it is retried next session.
8. **Saving.** A Save button that is disabled while the form is unchanged or submitting (no unsaved-changes warning on leaving); a success toast; backend validation errors shown beside the field; focus moves to the first error on failed submit. The session user (`useMe`) refreshes after a successful save so the new name appears in the account menu.

### AI access tab

9. **Current source banner.** States which source AI features use right now: your own key (naming the provider), the shared key (with the remaining monthly budget shown when the backend provides it), or none (with a short explanation of what is unavailable and that flashcards still work). All values come from the backend; the frontend does not decide priority.
10. **Provider cards.** One card each for **OpenAI** and **Anthropic**:
    - No key: an **Add key** form.
    - Key saved: shows "Key ending in ••••1234" (last four from the backend), with **Replace** and **Delete**.
    - The key field is a masked input with a show/hide toggle, `autocomplete="off"`. The only client rule is that it is not empty; the backend validates format and ownership, and its message shows beside the field.
    - After a successful save the field is cleared and the key is never rendered again anywhere; the key value is not kept in the query cache, logs, or component state beyond the submit.
    - Delete asks for confirmation in a dialog and explains the consequence (AI features fall back to the shared key if enabled, otherwise unavailable).
11. **Test AI access.** A main button that asks the backend to run a small test call against the active source, plus a small **Test** action on each saved provider card that tests that key. Shows a loading state, then on success the provider, model, and latency; on failure a typed message with guidance: `needs_api_key` (add a key or ask an admin to enable shared access), `budget_exceeded` (shared budget used up; add your own key or wait for next month), `provider_error` (the provider rejected or failed the request; check the key), plus `rate_limited` and `network_error`. The main button is available regardless of source; with no source it explains how to get set up rather than failing opaquely.
12. **Privacy copy.** A short note that keys are stored encrypted and only the last four characters are ever shown. Wording stays accurate to what the backend does.

### Data

13. **Schemas (local placeholders, per 04):** profile update request (display name, timezone), AI access summary (active source, shared budget remaining, providers with last four), key save request (provider, key), key delete, test result (provider, model, latency in ms).
14. **Hooks:** `useUpdateProfile`, `useAiAccess`, `useSaveApiKey`, `useDeleteApiKey`, `useTestAiAccess`. Saving or deleting a key invalidates AI access; the saved key text is never placed in cache keys or returned data. Mutation state is reset after use so the value cannot linger.
15. **Mock handlers and fixtures:** learner with no keys, with one key, with both; shared key enabled with a budget; no source at all. Test endpoint returns success, and each typed error through the simulated conditions from 04. Mocks never echo a submitted key back.

### Tests

16. - Tabs route correctly, `/settings` redirects, and the review spec's AI link lands on the AI tab.
    - Profile: save sends the right payload, success toast and refreshed name in the account menu, backend validation error shown beside the field; Save disabled when unchanged.
    - Email is read-only; no password controls exist.
    - Timezone: Change opens the searchable list; selecting and saving updates; missing stored timezone triggers one silent save of the detected value and failure does not block.
    - AI access: banner renders each source state including the shared budget.
    - Key form: empty submission blocked, valid submission clears the field and shows only the last four, the submitted key never appears in the DOM afterward, backend error shows beside the field.
    - Replace and delete flows, delete requires confirmation.
    - Test AI access shows success details and each typed error with its guidance.

## Out of scope

- Password change, email change, account deletion.
- Gamification settings (added by the gamification specs as another tab).
- Admin-side shared-key and budget management (admin specs).
- Choosing models or providers beyond OpenAI and Anthropic.
- Usage history for the learner.

## Conventions

- Keys are secrets: never log, persist to storage, or place in URLs, query keys, or error messages.
- Warm, plain-language copy; errors never blame the learner.
- Design system components, semantic tokens, accessible forms (labels, `aria-describedby` for errors, focus management).

## Acceptance criteria

- A mock learner can edit their name and timezone, add, replace, and delete keys for both providers, and run the AI test through each outcome, using keyboard only.
- No key value is present in the DOM, storage, query cache, or console output after a save (verified in tests).
- Tabs and forms work at 320 px with no horizontal scrolling.
- Typecheck, lint, and tests pass.

## Open questions

None. Resolved: first-session timezone save is silent; one main Test AI access button plus a test action on each saved key card; no unsaved-changes warning.
