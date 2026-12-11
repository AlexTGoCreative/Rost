# Rost

A personal life organizer for one person's iPhone: money, budget, savings goals, wishlist, car, trips, notes, tasks, calendar. Offline, local data only, Romanian and English.

It is a web app (React 19, TypeScript, Vite, Tailwind 4, Motion, Zustand) wrapped as a native iOS app with Capacitor 9. There is no Mac: the iOS build runs on GitHub Actions and the .ipa is sideloaded from Windows. See README.md.

## Commands

```bash
npm run dev -- --port 5199   # dev server (the screenshot script expects this port)
npm run typecheck            # tsc --noEmit
npm test                     # vitest: parser, money, translations parity
npm run build                # typecheck + production build
node scripts/shot.mjs home money --light --en   # screenshots at iPhone size, into ./screenshots
node scripts/e2e.mjs      # browser check: quick add, backup round trip, restart, passcode
node scripts/smoke.mjs    # opens every screen and sheet, with and without data, in both languages
node scripts/audit.mjs    # touch targets under 44pt and sideways overflow (add --scenes=scripts/scenes.<area>.mjs)
```

The three browser scripts need the dev server on port 5199. Run them, the tests and the build before calling a change done. The iOS build itself cannot be run on this machine (no Mac); it runs in `.github/workflows/ios.yml`.

## Layout

```
src/lib/        types.ts (the data model), dates.ts, money.ts, quick.ts (natural-language parser)
src/store/      store.ts (Zustand + IndexedDB), finance.ts (calculations), actions.ts (multi-step changes), agenda.ts
src/i18n/       index.ts + dict/<area>.ts, one file per area, { en, ro } with identical keys
src/ui/         the component kit; import everything from '@/ui'
src/nav/        nav.ts (tabs, pushed screens, sheets), registry.tsx, Shell.tsx
src/native/     device services: lock, backup, notifications, haptics
src/features/   one folder per area; each index.tsx exports `routes`, `sheets` and its tab or section components
```

## Rules

**Data.** Read with `useStore((s) => s.db.<collection>)` and `useStore((s) => s.settings)`. Write with `useStore.getState().add / update / remove`, or with a function from `src/store/actions.ts` when one exists for the job (it keeps linked records in step: a car log and its expense, a wish and its goal). Money is integer minor units plus a currency code. Dates are `YYYY-MM-DD` strings; use `src/lib/dates.ts`, never `new Date(string)`. Put calculations in `src/store/finance.ts` (shared) or the feature's own `calc.ts` / `logic.ts`, not in components. Derive with `useMemo`; never store derived values.

**Navigation.** `nav.push('goal', { id })` opens a pushed screen, `nav.openSheet('tx', { preset })` opens a bottom sheet, `nav.setTab('money')` switches tabs. Screens and sheets are looked up by name in the `routes` and `sheets` maps each feature exports. A sheet component receives its props plus `onClose`. Features never import each other; they call each other by these names.

**Text.** Every visible string goes through `const t = useT()`: `t('money.addExpense')`, counted strings `t.n('common.days', n)`. Add keys to both `en` and `ro` in the area's dict file. Romanian uses proper diacritics (ă â î ș ț with comma below). Plain, short, sentence case. No emoji anywhere.

**Design.** Use the kit in `@/ui` and the Tailwind tokens; no raw hex colours or pixel font sizes in components.
- Colours: `bg-bg` page, `bg-surface` cards, `bg-surface-2` insets, `text-ink` / `text-ink-2` / `text-ink-3`, `text-primary`, `bg-primary-fill text-on-primary`, `text-positive|negative|warning` with `bg-*-soft`, `border-line`. Category and goal colours are slots 1 to 8: `slotColor(n)` or the `color` prop of `IconTile`, `Progress`, `Ring`.
- Type: `text-caption` `text-footnote` `text-subhead` `text-body` `text-headline` `text-title` `text-large` `text-hero`. Body text is `text-body`; secondary lines `text-footnote text-ink-3`.
- Shapes: cards `rounded-card`, controls `rounded-control`. Spacing on a 4/8 rhythm; pages have 16px side padding (Screen adds it).
- Amounts always render through `<Money amount currency />` (it formats for the language and blurs when "hide amounts" is on). Text never takes a category colour; the coloured mark beside it carries identity.
- Every tappable thing is a real `<button>`, at least 44px in its hit area, with the `press` class for pressed feedback. Icon-only buttons need a label (`IconButton` requires one).
- Icons come from the registry in `src/ui/icons.tsx` (`<Icon name="car" />`). If one is missing, import it from `lucide-react` inside your feature rather than editing the registry.
- Motion: sheets, pushed screens and segmented controls already animate. Add motion only where it explains a change (a bar growing, a row leaving). Nothing loops. `prefers-reduced-motion` is honoured globally.
- Empty collections show `<Empty icon title text action />`, never a blank area.

**Forms.** A form is a `<Sheet title onClose action={{ label: t('common.save'), onClick: save, disabled }}>` holding `<Field label>` controls. The main amount uses `<AmountInput hero autoFocus />`. Validate on save: set an error string on the field (`<Field error>`), do not disable Save silently for a reason the user cannot see. When editing, put a `<Button variant="danger" full icon="trash">` at the bottom, guarded by `await confirmDelete()`. After saving call `haptic('success')` and `onClose()`; use `toast()` only when the result is not visible on screen.

## Do not

- Do not add dependencies without a clear need; the bundle ships inside the app.
- Do not use regex lookbehind, or CSS that needs iOS newer than 16.0 without a fallback.
- Do not call the network. The one exception is the exchange-rate refresh in Settings, which the user triggers.
- Do not commit anything from `ios/App/App/public`, `dist`, or `screenshots`.
