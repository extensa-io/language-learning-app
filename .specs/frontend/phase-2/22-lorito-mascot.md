# 22 Lorito mascot

Status: ready. Roadmap item: Lorito Mascot.

Phase: 2, Reviews, reading, practice, and lessons (area A · Review and Today).

## Goal

An original, simple, friendly parrot named Lorito who appears only when gamification is on, with short encouraging lines in the app's voice.

## Depends on

- 02 Design system (tokens), 21 Gamification UI (the visibility gate and celebration points).

## In scope

1. **Artwork.** One original SVG parrot built from simple geometric shapes using design tokens (parrot green, sunflower, coral accents), readable at 32, 64, and 160 px and in both themes. It must not resemble any existing character or brand mascot. A short note records how it was produced (drawn by hand from primitives, no copied or generated reference) for the project's report.
2. **Moods.** A small set of poses via the same SVG with swappable parts: neutral, happy, celebrating, and encouraging. No complex animation; optional gentle idle motion is disabled under `prefers-reduced-motion`.
3. **Component.** `<Lorito mood size />` renders the SVG as decorative (hidden from assistive technology) with the accompanying line as real text next to it.
4. **Where it appears.** Only when gamification is enabled for the active language: Today greeting, review and lesson summaries and the level-up moment (21), and empty states on Today. Never on error screens, settings, admin pages, or during exercises.
5. **Lines.** A single copy file of short lines per context, in the design doc's tone (warm, direct, encouraging, never guilt-tripping). A line is chosen per context and stays stable for the visit (not re-randomized on every render). Lines contain no promises about the learner's data that the backend could contradict.
6. **Placement.** Never covers content or controls; on narrow screens it is smaller or omitted; layouts must not shift when it loads.
7. **Dark mode.** Colors come from tokens and meet contrast needs against both backgrounds.

### Tests

8. - Not rendered anywhere when gamification is disabled.
    - Renders each mood with accessible text equivalent supplied by the line and the SVG hidden from assistive technology.
    - Line selection is stable within a visit and covers every context.
    - Reduced motion disables idle motion.
    - A snapshot test of the SVG at each size guards against accidental changes.

## Out of scope

- Animated or video mascot, voice, sound, or merchandise-style variations.
- Customization or unlockable outfits.
- Mascot in the marketing site, PWA icons, or favicon (the PWA uses generic icons).

## Decisions and assumptions

- The mascot is decorative; meaning is carried by the text line.
- Four moods are enough for now.

## Acceptance criteria

- The mascot appears in the listed places for a learner with gamification on, and nowhere for one with it off, looks correct at all sizes in both themes, and the artwork note exists.
- Typecheck, lint, and tests pass.
