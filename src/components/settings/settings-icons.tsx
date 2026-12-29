/**
 * White line icons for the tiles in Account Settings' rows (design pass, 2026-12-29; drawn as in the
 * approved mockup). The other rows use icons the app already had (ui/icons.tsx).
 */
const common = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/** Two people: Partners. */
export function PartnersIcon() {
  return (
    <svg {...common}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.5 3.3-5.5 6.5-5.5s5.7 2 6.5 5.5" />
      <circle cx="17" cy="9" r="2.8" />
      <path d="M17 14.5c2.5 0 4 1.5 4.5 4" />
    </svg>
  );
}

/** A phone: My Devices. */
export function MobileIcon() {
  return (
    <svg {...common}>
      <rect x="6" y="2" width="12" height="20" rx="3" />
      <path d="M11 18h2" />
    </svg>
  );
}

/** A screen on a stand: This Device. */
export function ScreenIcon() {
  return (
    <svg {...common}>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}

/** A key: Passkeys. */
export function KeyIcon() {
  return (
    <svg {...common}>
      <circle cx="8" cy="12" r="4" />
      <path d="M12 12h9M18 12v3M21 12v2" />
    </svg>
  );
}

/** A shield: Privacy Policy. */
export function ShieldIcon() {
  return (
    <svg {...common}>
      <path d="M12 3l8 3v6c0 4.5-3.5 8-8 9-4.5-1-8-4.5-8-9V6z" />
    </svg>
  );
}

/** A page of text: Terms. */
export function PageIcon() {
  return (
    <svg {...common}>
      <path d="M7 3h7l4 4v14H7zM10 12h5M10 16h5" />
    </svg>
  );
}

/** A globe: Language. */
export function GlobeIcon() {
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" />
    </svg>
  );
}
