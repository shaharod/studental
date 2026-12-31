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

/* ---------------------------------------------------------------------------
   Redesign 2 icons (drawn on the design boards, all approved by the user): <Icon name="filter" />.
   One list of drawings instead of one function per icon. New drawings: ask the user first.
   --------------------------------------------------------------------------- */
const person = (
  <>
    <circle cx="9" cy="8" r="4" />
    <path d="M2 21a7 7 0 0 1 14 0" />
  </>
);
const page = <rect x="3" y="5" width="18" height="16" rx="2" />;
const dot = (cx: number, cy: number, r = 1.3) => <circle cx={cx} cy={cy} r={r} fill="currentColor" />;
const toothOutline =
  "M7 3c-2.5 0-4 2-4 4.5 0 2.2.8 3.6 1.4 5.6.5 1.8.6 3.6 1 5.4.3 1.5.9 2.5 1.8 2.5 1.2 0 1.4-1.6 1.7-3.4.3-1.6.7-3.1 2.1-3.1s1.8 1.5 2.1 3.1c.3 1.8.5 3.4 1.7 3.4.9 0 1.5-1 1.8-2.5.4-1.8.5-3.6 1-5.4.6-2 1.4-3.4 1.4-5.6C21 5 19.5 3 17 3c-1.8 0-2.8 1-5 1S8.8 3 7 3z";
const moon = "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z";
const boxLine = <rect x="4.75" y="6.75" width="14.5" height="10.5" rx="2.5" fill="none" strokeWidth="1.6" />;

const DRAWINGS = {
  // Buttons
  close: <path d="M6 6l12 12M18 6 6 18" />,
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  copy: <><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>,
  trash: <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6" />,
  pencil: <path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M6 12h12" />,
  more: <>{dot(5, 12)}{dot(12, 12)}{dot(19, 12)}</>,
  filter: <path d="M4 7h16M7 12h10M10 17h4" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>,
  back: <path d="M15 18l-6-6 6-6" />,
  forward: <path d="M9 18l6-6-6-6" />,
  upDown: <path d="M8 9l4-4 4 4M8 15l4 4 4-4" />,
  archive: <><rect x="2" y="3" width="20" height="5" rx="1" /><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4" /></>,
  envelope: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
  share: <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13" />,
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  // Calendar and appointments
  calendar: <>{page}<path d="M3 10h18M8 3v4M16 3v4" /></>,
  calendarPlus: <>{page}<path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5" /></>,
  calendarX: <>{page}<path d="M3 10h18M8 3v4M16 3v4M10 13.5l4 4M14 13.5l-4 4" /></>,
  calendarClock: <>{page}<path d="M3 10h18M8 3v4M16 3v4M12 13v3l2 1.5" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  main: <rect x="4" y="6" width="16" height="12" rx="3" fill="currentColor" stroke="none" />,
  assistant: boxLine,
  either: <>{boxLine}<path d="M4.75 9.25a2.5 2.5 0 0 1 2.5-2.5H12v10.5H7.25a2.5 2.5 0 0 1-2.5-2.5z" fill="currentColor" stroke="none" /></>,
  number: <path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16" />,
  // Things
  tooth: <path d={toothOutline} />,
  toothMark: <><path d={toothOutline} /><path d="M8.5 8.5c.8.6 1.9 1 3.5 1s2.7-.4 3.5-1" strokeWidth="1.4" /></>,
  cap: <><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11v5c2 2 10 2 12 0v-5" /></>,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><circle cx="17" cy="9" r="2.5" /><path d="M17 14.5a5 5 0 0 1 4.5 5" /></>,
  personPlus: <>{person}<path d="M19 8v6M16 11h6" /></>,
  personMinus: <>{person}<path d="M16 11h6" /></>,
  personUnknown: <><circle cx="10" cy="8" r="3.5" /><path d="M3.5 20a6.5 6.5 0 0 1 10-5.5M17 14.2a2 2 0 1 1 2.6 1.9c-.6.2-.9.6-.9 1.1v.4M18.7 20.5h.01" /></>,
  twoPeople: <><circle cx="8" cy="8" r="3" /><path d="M2.5 19a5.5 5.5 0 0 1 11 0" /><circle cx="16" cy="8" r="3" /><path d="M14.5 13.6A5.5 5.5 0 0 1 21.5 19" /></>,
  findSimilar: <><circle cx="10" cy="10" r="6.5" /><path d="M15 15l6 6" /><circle cx="10" cy="8.6" r="2" /><path d="M6.9 13.6a3.5 3.5 0 0 1 6.2 0" /></>,
  phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />,
  phoneOff: <path d="M5 4h3l1.5 4.5-2 1.5a11 11 0 0 0 6.5 6.5l1.5-2L20 16v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2zM3 3l18 18" />,
  chat: <path d="M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12z" />,
  pin: <><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  note: <path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h3" />,
  link: <><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L12 5.6" /><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2" /></>,
  list: <><path d="M8 6h13M8 12h13M8 18h13" />{dot(3.5, 6, 1)}{dot(3.5, 12, 1)}{dot(3.5, 18, 1)}</>,
  checklist: <path d="M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17M11 6h10M11 12h10M11 18h10" />,
  ring: <><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 8 8" strokeWidth="3.2" /></>,
  // Devices, account
  inbox: <><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" /></>,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>,
  install: <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />,
  download: <path d="M12 3v12M7 10l5 5 5-5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />,
  offline: <><path d="M7 7.2A5.5 5.5 0 0 0 6.5 18H17M10 5.4A6 6 0 0 1 18 10a4 4 0 0 1 2.6 7" /><path d="M3 3l18 18" /></>,
  devices: <><rect x="2" y="4" width="13" height="10" rx="1.5" /><path d="M6 18h5" /><rect x="16" y="8" width="6" height="13" rx="1.5" /></>,
  mobile: <><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M11 18h2" /></>,
  laptop: <><rect x="4" y="5" width="16" height="11" rx="1.5" /><path d="M2 19h20" /></>,
  screen: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
  qr: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" /></>,
  lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  key: <><circle cx="7.5" cy="15.5" r="4.5" /><path d="M10.7 12.3 20 3M16 7l3 3M14 9l2 2" /></>,
  keyPlus: <><circle cx="7.5" cy="15.5" r="4.5" /><path d="M10.7 12.3 17 6M14.5 8.5l2 2M19 13v6M16 16h6" /></>,
  faceId: <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 9v1.5M15 9v1.5M12 9v4h-1M9.5 16a4 4 0 0 0 5 0" />,
  box: <path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10" />,
  palette: <><path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.8 0-.5-.2-.9-.5-1.3-.3-.3-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z" />{dot(7.5, 11, 1.2)}{dot(10, 7, 1.2)}{dot(15, 7.5, 1.2)}</>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z" /></>,
  book: <path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v16H5.5A1.5 1.5 0 0 0 4 20.5zM4 20.5A1.5 1.5 0 0 0 5.5 22H20" />,
  shield: <path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z" />,
  document: <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h6" />,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  logOut: <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11" />,
  // The four greetings
  morning: <path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 4v4M9.5 6.5 12 4l2.5 2.5M4.9 11.6l1.4 1.4M19.1 11.6l-1.4 1.4" />,
  afternoon: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>,
  evening: <path d={moon} />,
  night: <path d={`${moon}M17 3v3M15.5 4.5h3M21 8.5v2M20 9.5h2`} />,
} as const;

export type IconName = keyof typeof DRAWINGS;
export const ICON_NAMES = Object.keys(DRAWINGS) as IconName[];

/** Icons that point along the reading direction: mirrored in Hebrew. */
const MIRRORED = new Set<IconName>(["back", "forward", "logOut"]);

/** One of the redesign's line icons, in the text color. `weight` = line thickness (1.8; 2.2 for small bold ones). */
export function Icon({ name, size = 20, weight = 1.8, className = "" }: { name: IconName; size?: number; weight?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={`shrink-0 ${MIRRORED.has(name) ? "sd-flip-rtl " : ""}${className}`}
    >
      {DRAWINGS[name]}
    </svg>
  );
}
