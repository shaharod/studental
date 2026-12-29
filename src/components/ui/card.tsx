/**
 * Grouped white cards on the grey page, like iPhone Settings (design pass, 2026-12-29).
 * - Card: a white rounded box. Rows inside it get a thin divider between them (starting after the icon).
 * - CardRow: one row: optional icon tile, label (+ a smaller second line), value, ›. It is a link
 *   with `href`, a button with `onClick`, otherwise plain.
 * - SectionHeader: a section's title above a card, with an optional link at the end ("See All").
 * - IconTile: the small colored square with a white icon used at the start of Settings rows.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRightIcon } from "./icons";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`overflow-hidden rounded-card bg-surface ${className}`}>{children}</div>;
}

/** Tile colors: blue = the accent; the rest are Apple's system colors, for telling Settings rows apart. */
const TILE = {
  blue: "bg-accent",
  green: "bg-tile-green",
  orange: "bg-tile-orange",
  red: "bg-tile-red",
  purple: "bg-tile-purple",
  grey: "bg-tile-grey",
  indigo: "bg-tile-indigo",
  teal: "bg-tile-teal",
} as const;
export type TileColor = keyof typeof TILE;

export function IconTile({ color = "blue", children }: { color?: TileColor; children: ReactNode }) {
  return (
    <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-tile text-white ${TILE[color]}`}>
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
  icon?: ReactNode;
  tile?: TileColor;
  /** Red label (Delete My Account, Log Out of All Devices). */
  danger?: boolean;
  href?: string;
  onClick?: () => void;
  /** Show the › even without href (e.g. a row that opens a dialog). Links always show it. */
  chevron?: boolean;
};

/**
 * The divider sits on each row's top edge except the first one's, inset past the icon
 * (`sd-card-row` in globals.css), so a card needs no extra markup between rows.
 */
export function CardRow({ label, detail, value, icon, tile, danger = false, href, onClick, chevron }: RowProps) {
  const showChevron = chevron ?? !!href;
  const body = (
    <>
      {icon && <IconTile color={tile}>{icon}</IconTile>}
      <span className="sd-card-row-text flex min-w-0 flex-1 items-center gap-3 py-3 pe-4">
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-body ${danger ? "text-danger" : "text-ink"}`}>{label}</span>
          {detail && <span className="block truncate text-footnote text-ink-2">{detail}</span>}
        </span>
        {value !== undefined && <span className="shrink-0 text-body text-ink-2">{value}</span>}
        {showChevron && (
          <span aria-hidden className="sd-flip-rtl shrink-0 text-ink-3">
            <ChevronRightIcon size={16} />
          </span>
        )}
      </span>
    </>
  );
  const cls = `sd-card-row flex min-h-12 w-full items-center gap-3 ps-4 text-start${
    href || onClick ? " active:bg-fill" : ""
  }`;
  if (href) return <Link href={href} className={cls}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cls}>{body}</button>;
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
