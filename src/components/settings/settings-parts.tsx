/**
 * Building blocks for Account Settings and its own screens (design pass, 2026-12-29), on top of ui/card.tsx:
 * grey page, large title with the round ‹, white cards with rows, small grey texts around them.
 */
import { Fragment, type ButtonHTMLAttributes, type ReactNode } from "react";
import { BackButton } from "@/components/ui/button";
import { FitLine } from "@/components/ui/fit-line";

/** A whole settings screen: the round ‹ (named "<back label>") and the title, then its cards. No `back`: title only. */
export function SettingsPage({ back, title, children }: { back?: { href: string; label: string }; title: string; children: ReactNode }) {
  return (
    <div className="sd-page-grey sd-column mx-auto flex w-full max-w-2xl flex-col gap-5">
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:gap-3.5">
        {back && <BackButton href={back.href} label={back.label} />}
        <FitLine className="text-large-title text-ink">{title}</FitLine>
      </div>
      {children}
    </div>
  );
}

/** A grey explanation, above a card or (with `below`) right under one. */
export function SettingsText({ children, below = false }: { children: ReactNode; below?: boolean }) {
  return <p className={`px-4 text-ink-2 ${below ? "-mt-3 text-footnote" : "text-subhead"}`}>{children}</p>;
}

/** A red error line. `inset`: lined up with the text around the cards. */
export function SettingsError({ children, inset = false }: { children: ReactNode; inset?: boolean }) {
  return <p role="alert" className={`text-subhead text-danger ${inset ? "px-4" : ""}`}>{children}</p>;
}

/** One thing in a list card (a device, a passkey, a partner): name, a grey second line, icon buttons at the end. Goes in a <ul>. */
export function ItemRow({ name, mark, detail, children }: { name: string; mark?: ReactNode; detail: ReactNode; children?: ReactNode }) {
  return (
    <li className="sd-card-row flex min-h-12 items-center ps-4">
      <div className="sd-card-row-text flex min-w-0 flex-1 items-center gap-1 py-2 pe-2">
        <div className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-body text-ink">{name}</span>
            {mark && <span className="shrink-0">{mark}</span>}
          </span>
          <span className="block text-footnote text-ink-2">{detail}</span>
        </div>
        {children}
      </div>
    </li>
  );
}

/** "Added Tue 29 Dec · Last used Today": a narrow row breaks only between the parts, never inside one. */
export function DetailParts({ parts }: { parts: string[] }) {
  return parts.map((p, i) => (
    <Fragment key={p}>
      {i > 0 && " "}
      <span className="whitespace-nowrap">{p}{i < parts.length - 1 && " ·"}</span>
    </Fragment>
  ));
}

/** An icon button inside a card row (44 px, no circle of its own). `label` is read out; `tip` is the tooltip. */
export function RowIconButton({
  label,
  tip = label,
  danger = false,
  children,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "title" | "className"> & {
  label: string;
  tip?: string;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={tip}
      {...props}
      className={`sd-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-2 disabled:opacity-40 ${
        danger ? "text-danger" : "text-ink-2"
      }`}
    >
      {children}
    </button>
  );
}
