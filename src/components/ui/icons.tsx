/**
 * Small line icons (20 × 20, drawn in the text color). Always paired with a label for screen readers
 * (aria-label on the button), so the icons themselves are hidden from them.
 */

const common = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/** Two overlapping squares: the usual "copy" sign. */
export function CopyIcon() {
  return (
    <svg {...common}>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg {...common}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

/** An arrow down onto a line: download. */
export function DownloadIcon() {
  return (
    <svg {...common}>
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
}

/** A pencil: rename / edit. */
export function PencilIcon() {
  return (
    <svg {...common}>
      <path d="M21.2 6.8a2.6 2.6 0 0 0-3.7-3.7L4 16.6 3 21l4.4-1Z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}

/** A box with a lid: archive. */
export function ArchiveIcon() {
  return (
    <svg {...common}>
      <rect x="2" y="3" width="20" height="5" rx="1" />
      <path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8" />
      <path d="M10 12h4" />
    </svg>
  );
}

/** A trash can: delete. */
export function TrashIcon() {
  return (
    <svg {...common}>
      <path d="M3 6h18" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

/** Three dots in a row: a "More" menu (Inbox opened message, M2-H). Filled, so they read as dots. */
export function MoreIcon() {
  return (
    <svg {...common} fill="currentColor" stroke="none">
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </svg>
  );
}

/** A closed envelope with a filled dot at its top right: Mark as Unread (Inbox, M2-H). */
export function MarkUnreadIcon() {
  return (
    <svg {...common}>
      <path d="M13 5H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6" />
      <path d="m2 8 10 6 4.5-2.7" />
      <circle cx="19.5" cy="5.5" r="3" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** A box with an arrow up: the usual "share" sign. */
export function ShareIcon() {
  return (
    <svg {...common}>
      <path d="M12 3v12" />
      <path d="m8 7 4-4 4 4" />
      <path d="M6 11H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1" />
    </svg>
  );
}

/** A small calendar page: a date box (16 × 16 unless a size is given). */
export function CalendarIcon({ size = 16 }: { size?: number }) {
  return (
    <svg {...common} width={size} height={size}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18" />
      <path d="M8 3v4" />
      <path d="M16 3v4" />
    </svg>
  );
}

/** A plain "+", drawn (a typed "+" sits off-center in a round button). */
export function PlusIcon({ size = 20 }: { size?: number }) {
  return (
    <svg {...common} width={size} height={size} strokeWidth={2.5}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

/** A calendar page with a "+": add to (my own) calendar. */
export function CalendarPlusIcon({ size = 20 }: { size?: number }) {
  return (
    <svg {...common} width={size} height={size}>
      <path d="M21 12V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7" />
      <path d="M3 10h18" />
      <path d="M8 3v4" />
      <path d="M16 3v4" />
      <path d="M18 15v6" />
      <path d="M15 18h6" />
    </svg>
  );
}

/** A small clock: a time box (16 × 16 unless a size is given). */
export function ClockIcon({ size = 16 }: { size?: number }) {
  return (
    <svg {...common} width={size} height={size}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

/** Two people side by side: patients that look alike (Find Similar). Smaller sizes fit a word under it. */
export function TwinsIcon({ size = 20 }: { size?: number }) {
  return (
    <svg {...common} width={size} height={size}>
      <circle cx="8" cy="8" r="3.5" />
      <path d="M2 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1" />
      <circle cx="16.5" cy="8" r="3.5" />
      <path d="M16 14h1a5 5 0 0 1 5 5v1" />
    </svg>
  );
}

/** A sheet with a small table: export to Excel. */
export function SpreadsheetIcon({ size = 20 }: { size?: number }) {
  return (
    <svg {...common} width={size} height={size}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6" />
      <path d="M8 12h8v6H8Z" />
      <path d="M8 15h8" />
      <path d="M12 12v6" />
    </svg>
  );
}

/** An inbox tray: booking requests waiting for me (size 20 unless given). */
export function InboxIcon({ size = 20 }: { size?: number }) {
  return (
    <svg {...common} width={size} height={size}>
      <path d="M22 12h-6l-2 3h-4l-2-3H2" />
      <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
    </svg>
  );
}

/** An open book: the user guide (size 20 unless given). */
export function BookIcon({ size = 20 }: { size?: number }) {
  return (
    <svg {...common} width={size} height={size}>
      <path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z" />
      <path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

/** A person with a plus: add a patient (size 20 unless given). */
export function AddPersonIcon({ size = 20 }: { size?: number }) {
  return (
    <svg {...common} width={size} height={size}>
      <circle cx="9" cy="8" r="4" />
      <path d="M2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1" />
      <path d="M19 8v6" />
      <path d="M16 11h6" />
    </svg>
  );
}

/** ‹ : back. Flips in Hebrew when its parent gives it `sd-flip-rtl`. */
export function ChevronLeftIcon({ size = 20 }: { size?: number }) {
  return (
    <svg {...common} width={size} height={size} strokeWidth={2.5}>
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

/** › : opens the next screen (end of a list row). Flips in Hebrew when its parent gives it `sd-flip-rtl`. */
export function ChevronRightIcon({ size = 20 }: { size?: number }) {
  return (
    <svg {...common} width={size} height={size} strokeWidth={2.5}>
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

/*
 * Tab bar / sidebar icons (design step 1). Outline when not selected, filled when selected (Apple's
 * habit). 26 px in the phone tab bar, 20 px in the computer sidebar.
 */
type TabIconProps = { selected?: boolean; size?: number };
const tab = (selected: boolean, size: number) => ({
  ...common,
  width: size,
  height: size,
  strokeWidth: 1.35,
  fill: selected ? "currentColor" : "none",
});

/** A house. */
export function TabHomeIcon({ selected = false, size = 26 }: TabIconProps) {
  return (
    <svg {...tab(selected, size)}>
      <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
    </svg>
  );
}

/** A calendar page with two rings. Selected: a filled top band, the page stays open. */
export function TabCalendarIcon({ selected = false, size = 26 }: TabIconProps) {
  return (
    <svg {...tab(false, size)}>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      {selected && <path d="M3 8a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v2H3z" fill="currentColor" />}
      <path d="M3 10h18M8 3v4M16 3v4" />
      {selected &&
        [8, 12, 16].flatMap((x) => [14, 17.5].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.1" fill="currentColor" stroke="none" />))}
    </svg>
  );
}

/** Two people. */
export function TabPatientsIcon({ selected = false, size = 26 }: TabIconProps) {
  return (
    <svg {...tab(selected, size)}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.5 3.3-5.5 6.5-5.5s5.7 2 6.5 5.5z" />
      <circle cx="17" cy="9" r="2.8" />
      {selected ? (
        <path d="M15.3 14.8c.5-.2 1.1-.3 1.7-.3 2.5 0 4 1.5 4.5 4.5h-4.6c-.3-1.6-.8-3-1.6-4.2z" />
      ) : (
        <path d="M17 14.5c2.5 0 4 1.5 4.5 4" />
      )}
    </svg>
  );
}

/** A graduation cap. */
export function TabCoursesIcon({ selected = false, size = 26 }: TabIconProps) {
  return (
    <svg {...tab(selected, size)}>
      <path d="M2 9l10-5 10 5-10 5z" />
      <path d="M6 11v5c2 2 10 2 12 0v-5" fill="none" />
      {selected && <path d="M6 11.5 12 14.5l6-3V16c-2 2-10 2-12 0z" />}
    </svg>
  );
}

/** A phone handset: call (Home's call button, the patient page). size 18 unless given. */
export function PhoneIcon({ size = 18 }: { size?: number }) {
  return (
    <svg {...common} width={size} height={size}>
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
    </svg>
  );
}

/** ✕: close a window (the round grey button in a Dialog's title row). */
export function XIcon({ size = 14 }: { size?: number }) {
  return (
    <svg {...common} width={size} height={size} strokeWidth={2.5}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
