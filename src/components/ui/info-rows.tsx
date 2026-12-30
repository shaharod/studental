/**
 * r2:screens-b. Plain facts in a white card, an icon instead of a written label (the word is still there for
 * screen readers and as a tooltip): an opened Inbox message's date, time, patient, address…
 */
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";

export function InfoRows({ children }: { children: ReactNode }) {
  return <dl className="overflow-hidden rounded-[0.875rem] bg-surface shadow-card">{children}</dl>;
}

export function InfoRow({ icon, label, detail, end, children }: { icon: IconName; label: string; detail?: string; end?: ReactNode; children: ReactNode }) {
  return (
    <div className="group flex min-h-12 items-center gap-3 ps-3.5">
      <dt title={label} className="flex shrink-0 text-link">
        <Icon name={icon} weight={1.8} />
        <span className="sr-only">{label}</span>
      </dt>
      <dd className="flex min-h-12 min-w-0 flex-1 items-center gap-3 border-separator pe-3 text-body text-ink group-not-last:border-b-[0.5px]">
        <span className="flex min-w-0 flex-1 flex-col gap-px py-2">
          <span>{children}</span>
          {detail && <span className="text-footnote text-ink-2">{detail}</span>}
        </span>
        {end}
      </dd>
    </div>
  );
}
