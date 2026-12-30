/**
 * Grouped white cards on the grey page, like iPhone Settings (design pass, 2026-12-29).
 * - Card: a white rounded box. Rows inside it get a thin divider between them (starting after the icon).
 * - CardRow: one row: optional icon tile, label (+ a smaller second line), value, ›. It is a link
 *   with `href`, a button with `onClick`, otherwise plain.
 * - SectionHeader: a section's title above a card, with an optional link at the end ("See All").
 * - IconTile: the small tinted square with an icon used at the start of Settings rows.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRightIcon } from "./icons";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`overflow-hidden rounded-card bg-surface shadow-card ${className}`}>{children}</div>;
}

/** Tile colors: the palette's tint for most rows, grey for the quiet ones, red for what can't be undone. */
const TILE = {
  tint: "bg-accent-tint text-link",
  grey: "bg-fill text-ink-2",
  red: "bg-danger-tint text-danger",
} as const;
export type TileColor = keyof typeof TILE;

export function IconTile({ color = "tint", children }: { color?: TileColor; children: ReactNode }) {
  return (
    <span aria-hidden className={`flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-tile ${TILE[color]}`}>
      {children}
    </span>
  );
}

type RowProps = {
  label: ReactNode;
  /** A smaller grey second line under the label. */
  detail?: ReactNode;
  /** Shown at the end, grey (e.g. "2 devices"), or any element (a switch, a Pill). */
  value?: ReactNode;
  /** The value gives way ("…") when the row is too narrow; the label always stays whole. Texts do by themselves. */
  valueShrinks?: boolean;
  icon?: ReactNode;
  tile?: TileColor;
  /** Red label (Delete My Account, Log Out of All Devices). */
  danger?: boolean;
  href?: string;
  onClick?: () => void;
  /** Show the › even without href (e.g. a row that opens a dialog). Links always show it. */
  chevron?: boolean;
  /** Marked as the open one (a list with its screen next to it, on computers only). */
  current?: boolean;
  disabled?: boolean;
};

/**
 * The divider sits on each row's top edge except the first one's, inset past the icon
 * (`sd-card-row` in globals.css), so a card needs no extra markup between rows.
 */
export function CardRow({ label, detail, value, valueShrinks = typeof value === "string", icon, tile, danger = false, href, onClick, chevron, current = false, disabled }: RowProps) {
  const showChevron = chevron ?? !!href;
  const labelWhole = valueShrinks && !detail;
  const body = (
    <>
      {icon && <IconTile color={tile ?? (danger ? "red" : "tint")}>{icon}</IconTile>}
      <span className="sd-card-row-text flex min-w-0 self-stretch flex-1 items-center gap-2 py-2 pe-3">
        <span className={labelWhole ? "max-w-full flex-none" : "min-w-0 flex-1"}>
          <span className={`block truncate text-body ${danger ? "text-danger" : "text-ink"}`}>{label}</span>
          {detail && <span className="block truncate text-footnote text-ink-2">{detail}</span>}
        </span>
        {value !== undefined && <span className={`text-headline font-normal text-ink-2 ${labelWhole ? "ms-auto min-w-0 truncate" : "shrink-0"}`}>{value}</span>}
        {showChevron && (
          <span aria-hidden className="sd-flip-rtl shrink-0 text-ink-3">
            <ChevronRightIcon size={16} />
          </span>
        )}
      </span>
    </>
  );
  const cls = `sd-card-row flex min-h-12 w-full items-center gap-3 ps-3.5 text-start disabled:opacity-50${
    href || onClick ? " active:bg-fill" : ""
  }${current ? " lg:bg-accent-tint" : ""}`;
  if (href) return <Link href={href} aria-current={current ? "page" : undefined} className={cls}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} disabled={disabled} className={cls}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

export function SectionHeader({ title, action }: { title: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex items-end justify-between gap-3 px-1">
      <h2 className="text-section text-ink">{title}</h2>
      {action}
    </div>
  );
}
