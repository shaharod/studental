"use client";
/**
 * One patient in My Patients (redesign 2): a white card of its own with the initials, the name, the code and
 * the coming (or last) visit's procedure, and when that visit is. Tap: the card grows into the patient's page.
 * The one open next to the list (computers) is tinted.
 */
import { usePathname } from "next/navigation";
import { OpenCard, OpenLink } from "@/components/transitions";
import { ROW_PRESS } from "@/components/ui/button";
import { ChevronRightIcon, Icon } from "@/components/ui/icons";
import { APP_ROUTES, patientRoute } from "@/lib/app-routes";
import { initials } from "@/lib/greeting";
import { useFormatLocale, useT } from "@/lib/i18n/client";
import { visitPill, type ListPatient } from "@/lib/patients/list";

/** The transition name a card shares with the top of the patient's page. */
export const patientCardId = (code: string) => `patient-${code}`;

export function InitialsCircle({ name, size, codesOnly = false, className = "" }: { name: string | undefined; size: "row" | "page"; /** No names here: a person, not "?". */ codesOnly?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${size === "page" ? "h-18 w-18 text-[1.75rem]" : "h-9.5 w-9.5 text-sm"} ${className || "bg-accent-tint text-link"}`}
    >
      {codesOnly ? <Icon name="person" size={size === "page" ? 34 : 18} /> : initials(name) || "?"}
    </span>
  );
}

export function PatientCard({ patient: p, codesOnly, now, timeZone }: { patient: ListPatient; /** A phone browser: the code in place of the name. */ codesOnly: boolean; now: string; timeZone: string }) {
  const t = useT();
  const formatLocale = useFormatLocale();
  const path = usePathname();
  const current = decodeURIComponent(path) === patientRoute(p.code);
  const pill = visitPill(p.visits, now, { formatLocale, timeZone }, t.calendar.today);
  const procedure = (p.visits?.next ?? p.visits?.last)?.title;
  const card = (
    <OpenLink
      href={patientRoute(p.code)}
      aria-current={current ? "page" : undefined}
      className={`${ROW_PRESS} flex min-h-15 items-center gap-3 rounded-[0.875rem] py-2.5 ps-3.5 pe-3 shadow-card lg:px-3 ${current ? "bg-surface lg:bg-accent-tint" : "bg-surface"}`}
    >
      <InitialsCircle name={p.name} codesOnly={codesOnly} size="row" className={`text-link ${current ? "bg-accent-tint lg:bg-surface" : "bg-accent-tint lg:bg-fill"}`} />
      <span className="sd-press-text sd-press-start flex min-w-0 flex-1 flex-col">
        <span className={`truncate text-headline font-normal lg:text-subhead lg:font-semibold ${p.name || codesOnly ? "text-ink" : "text-ink-2"}`}>{codesOnly ? <bdi dir="ltr">{p.code}</bdi> : p.name || t.patients.noNameYet}</span>
        <span className="truncate text-footnote text-ink-2">
          {!codesOnly && <bdi dir="ltr">{p.code}</bdi>}
          {procedure && <>{!codesOnly && " · "}<bdi>{procedure}</bdi></>}
        </span>
      </span>
      {pill && (
        <span
          className={`-ms-1 shrink-0 rounded-full px-2.5 py-1 text-footnote whitespace-nowrap lg:px-2 lg:py-0.75 lg:text-caption ${
            pill.coming ? `font-semibold text-link lg:font-medium ${current ? "bg-accent-tint lg:bg-surface" : "bg-accent-tint"}` : "text-ink-2"
          }`}
        >
          {pill.text}
        </span>
      )}
      <span aria-hidden className="sd-flip-rtl -ms-1.5 -me-1 shrink-0 text-ink-3 lg:hidden">
        <ChevronRightIcon size={16} />
      </span>
    </OpenLink>
  );
  return (
    <li aria-label={t.patients.patientCode(p.code)}>
      {/* Only while the list is the page: next to an open patient, the same name would be on the screen twice. */}
      {path === APP_ROUTES.patients ? <OpenCard id={patientCardId(p.code)}>{card}</OpenCard> : card}
    </li>
  );
}
