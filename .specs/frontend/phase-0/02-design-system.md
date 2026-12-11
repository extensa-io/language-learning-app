# 02 Design system

Status: ready. Roadmap items: Design System, Theme Toggle.

Phase: 0, Foundations and app shell (refinements).

**Phase 0 is already underway.** The Phase 0 spec and its tickets already scope this area. Treat this document as detailed requirements to reconcile with those tickets, not as new scope; where they differ (for example mock data handling), raise it with the Phase 0 ticket owners instead of silently changing either.

## Goal

The visual foundation every screen uses: color tokens in light and dark, typography, the component library, motion rules, and a theme toggle. After this ticket, later tickets compose screens from these parts and do not invent styling.

## Depends on

01 App shell (the `apps/web` package and test setup).

## In scope

1. **Tailwind CSS v4** with CSS-first configuration. Check the live Tailwind and shadcn/ui documentation for the current v4 setup rather than assuming file shapes.
2. **Tokens.** `src/styles/tokens.css` defines every color as a CSS variable with light and dark values, mapped into the Tailwind theme (`@theme`). Palette from the design doc:
   - Primary, parrot green: light `#1F9D55`, dark `#3CCB7F`.
   - Accent, sunflower: `#F2B705`.
   - Danger, coral: `#E5533D`.
   - Info and learning tint, sky: `#3B82F6` at low opacity.
   - Neutrals: slate scale.
   - Semantic names for use in components (background, foreground, muted, border, ring, primary, accent, danger, info, plus the reader word-status colors: unknown amber, learning sky), so components never reference raw palette values.
   - Dark-mode values for sunflower, coral, and sky are chosen in this ticket and recorded in the spec's contrast table (see acceptance criteria).
3. **Typography.** Inter (interface) and Literata (reading and exercise sentences), self-hosted through Fontsource, subsets covering the accented Latin characters of French, Spanish, Italian, and Portuguese. Tokens and utility classes for:
   - Interface type scale: 12, 14, 16, 18, 20, 24, 30, and 36 px, with weights and line heights defined per step.
   - Shape and depth: 8 px base radius, larger radius for cards and dialogs, very light shadows only on popovers and dialogs.
   - Reading text: 18 px base on mobile and 20 px from `lg`, line height 1.6, measure capped at 68ch. Exposed as a reusable class or component, since the reader and exercise player both use it.
4. **shadcn/ui** initialized into `src/components/ui/` and styled by the tokens, with: button, card, input, textarea, label, dialog, popover, toast (Sonner), tabs, badge, progress, switch, dropdown menu, table, skeleton. Icons from lucide-react. Components keep the stock shadcn APIs so later tickets can rely on its documentation.
5. **Component variants for the product.** Button variants (primary, secondary, ghost, danger), sizes with a minimum 44 px touch target on touch layouts, badge variants for status (success, warning, info, neutral), and visible focus rings on every interactive component.
6. **Motion.** Transitions of 150 to 200 ms with ease-out as shared tokens. A single `prefers-reduced-motion` rule that disables non-essential animation and transitions app-wide.
7. **Theme toggle.**
   - Three modes: system, light, dark. Default is system.
   - Choice persisted in `localStorage`; invalid or missing stored values fall back to system.
   - Applied before first paint (a small inline script in `index.html` sets the class or attribute on the root element) so there is no flash of the wrong theme.
   - Follows live changes to the OS preference while in system mode.
   - A `ThemeToggle` component (dropdown or segmented control, keyboard accessible, labelled for screen readers) and a `useTheme` hook. Where it is placed in the layout is decided in 03.
8. **Showcase route.** Kept in the app as a development-only route (for example `/dev/design`) rendering every component, variant, and the type scale in both themes. Excluded from production builds. Used for visual checks and screenshots.
9. **Tests.**
   - Theme toggle switches modes, persists the choice, and restores it on reload.
   - Stored garbage values fall back to system.
   - System mode reacts to a mocked `matchMedia` change.
   - Toggle is operable by keyboard and has an accessible name.

## Out of scope

- Layout, navigation, and where the toggle lives (03).
- Product-specific components such as the reader token, review card, or exercise renderers (built in their own tickets from these parts).
- The mascot and celebration animations (gamification tickets).
- Icon set for the PWA (PWA ticket).

## Conventions

- Components reference semantic tokens only, never raw hex values.
- Named exports; stock shadcn component files keep their structure except where tokens or variants require changes.
- Copy and tone follow the design doc: warm, direct, encouraging.

## Acceptance criteria

- Both themes render the showcase route correctly; switching modes has no flash on reload with either theme stored.
- Body text and buttons meet WCAG AA contrast in both themes. The measured ratios for each text/background and button pairing are recorded in a table at the end of this spec's implementation notes.
- Inter and Literata load from the bundle (no external font requests) and render accented characters for all four languages.
- Reading text matches the specified size, line height, and measure at mobile and desktop widths.
- With reduced motion enabled in the OS, no transitions or animations run.
- Every component in the listed set appears in the showcase route with its variants and focus state.
- Typecheck, lint, and tests pass.

## Open questions

None. Resolved: type scale, radius, and shadows use the defaults above (no existing design reference); toast uses Sonner; the showcase route stays.
