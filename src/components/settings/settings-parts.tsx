/**
 * Building blocks for Account Settings and its own screens (design pass, 2026-12-29), on top of ui/card.tsx:
 * grey page, large title with the round ‹, white cards with rows, small grey texts around them.
 */
import { Icon, type IconName } from "@/components/ui/icons";
import { APP_ROUTES } from "@/lib/app-routes";
import { Fragment, type ButtonHTMLAttributes, type ReactNode } from "react";
import { BackButton } from "@/components/ui/button";
import { FitLine } from "@/components/ui/fit-line";

/**
 * A whole settings screen: the round ‹ (named "<back label>") and the title, then its cards. No `back`: title only.
 * On computers a screen of Account Settings' list has no ‹: the list is right next to it.
 */
export function SettingsPage({ back, title, children }: { back?: { href: string; label: string }; title: string; children: ReactNode }) {
  const nextToList = back?.href.split("?")[0] === APP_ROUTES.account;
  return (
    <div className="sd-column mx-auto flex w-full max-w-2xl flex-col gap-4">
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:gap-3.5">
        {back && (
          <div className={nextToList ? "lg:hidden" : ""}>
            <BackButton href={back.href} label={back.label} />
          </div>
        )}
        <FitLine className="text-large-title text-ink">{title}</FitLine>
      </div>
      {children}
    </div>
  );
}

/** A grey explanation, above a card (with an icon before it) or, with `below`, right under one. */
export function SettingsText({ children, icon, below = false }: { children: ReactNode; icon?: IconName; below?: boolean }) {
  return (
    <div className={`flex items-start gap-1.75 px-3.5 text-footnote text-ink-2 ${below ? "-mt-2" : ""}`}>
      {icon && <span className="mt-px shrink-0"><Icon name={icon} size={15} /></span>}
      <p>{children}</p>
    </div>
  );
}

/** A red error line. `inset`: lined up with the text around the cards. */
export function SettingsError({ children, inset = false }: { children: ReactNode; inset?: boolean }) {
  return <p role="alert" className={`text-subhead text-danger ${inset ? "px-4" : ""}`}>{children}</p>;
}

/** One thing in a list card (a device, a passkey, a partner): a round icon or initials, name, a grey second line, icon buttons at the end. Goes in a <ul>. */
export function ItemRow({ avatar, name, mark, detail, children }: { avatar?: ReactNode; name: string; mark?: string | false; detail: ReactNode; children?: ReactNode }) {
  return (
    <li className="sd-card-row flex min-h-14 items-center gap-3 ps-3.5">
      {avatar && (
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-tint text-subhead font-semibold text-link">
          {avatar}
        </span>
      )}
      <div className="sd-card-row-text flex min-w-0 self-stretch flex-1 items-center gap-2 py-2 pe-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-1.5">
            <span className="min-w-0 text-body break-words text-ink">{name}</span>
            {mark && <span className="shrink-0 rounded-md bg-accent-tint px-1.5 py-0.5 text-[0.6875rem] leading-tight font-semibold text-link">{mark}</span>}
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

/** An icon button inside a card row: a 34 px circle, easy to hit (44 px) with a finger. `label` is read out; `tip` is the tooltip. */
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
      className={`sd-press relative inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full before:absolute before:-inset-1.25 disabled:opacity-40 ${
        danger ? "bg-danger-tint text-danger [--sd-press-bg:var(--sd-danger)]" : "bg-fill text-ink-2"
      }`}
    >
      {children}
    </button>
  );
}
