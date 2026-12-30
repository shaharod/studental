# Design rules

Rules the user set for how the app looks. Follow them on new screens, and on old ones when they are touched.

- **Icons instead of words for actions (2026-12-14).** An action with a clear icon shows the icon, not the word: Delete = red trash can, Edit / Rename = pencil, Archive = box, and so on. Icons live in `src/components/ui/icons.tsx`; the word stays as the button's `aria-label` and tooltip (`title`). **Each time, ask the user to approve the icon first** (show it, e.g. a screenshot) before committing. **Exception (2026-12-23):** actions with lasting account-wide consequences stay as words, not icons: "Delete My Account" is red text (like "Log out of all devices"), never a trash can.
- **Every button looks pressed when pressed (2026-12-30).** While a finger or mouse is down, every button shows the full pressed effect: darker color, a shadow inside, the button a bit smaller (about 94%) and its icon or text smaller still (about 82%), like the Settings button. A button that opens a menu, panel or sheet (filter, ⋯, +, Account) stays in this pressed look, filled with the main color, for as long as what it opened is open. Applies to new screens and to old ones when touched.
- **Titles use Title Case:** "My Patients", "Add Open Slot" (small words like "to", "the" stay lowercase).
- **Change only what was asked:** when one control changes, don't restyle the ones next to it.
- **Apple-style look (design pass, 2026-12-29).** Colors, corners and text sizes come from the theme only (`--sd-*` variables and `@theme` in `src/app/globals.css`): never raw `zinc-*`/`red-*` classes or new hex values in components. Accent = blue (`accent`), danger = `danger`, grey page with white cards (`page`/`surface`), dark values switch by themselves.
  - Text styles: `text-large-title` (page title), `text-title` (dialogs, names), `text-section`, `text-headline`, `text-body`, `text-subhead`, `text-footnote`, `text-caption`.
  - Buttons: `filled` (main action, blue capsule), `tinted` (other actions), `plain` (Cancel / Back / Not Now), `destructive` (red). Inputs use `.sd-input`.
  - Frame: phone = top row + bottom tab bar; computer = sidebar. Inner pages get a round ‹ back button, not a "‹ Home" link. Column pages add the `sd-column` class so the top row lines up.
  - Dialogs are bottom sheets on a phone (grabber bar), centred cards on a computer.
  - **Titles stay on one line (2026-12-29):** use `FitLine` (`src/components/ui/fit-line.tsx`) for big titles. A long title gets a little smaller (down to 80%); if it still doesn't fit, it goes on two balanced lines. Never cut with "…", never change the words to make it fit.
  - The plain no-internet pages copy the colors in `src/lib/pwa/plain-page.ts` (a test checks they match globals.css); the phone status bar color = the palette's page color (`appearance.palettes` in the config).
