# Design rules

Rules the user set for how the app looks. Follow them on new screens, and on old ones when they are touched.

- **Icons instead of words for actions (2026-12-14).** An action with a clear icon shows the icon, not the word: Delete = red trash can, Edit / Rename = pencil, Archive = box, and so on. Icons live in `src/components/ui/icons.tsx`; the word stays as the button's `aria-label` and tooltip (`title`). **Each time, ask the user to approve the icon first** (show it, e.g. a screenshot) before committing.
- **Titles use Title Case:** "My Patients", "Copy Last Week" (small words like "to", "the" stay lowercase).
- **Change only what was asked:** when one control changes, don't restyle the ones next to it.
