/**
 * What a list shows when it has nothing yet (design pass, 2026-12-29): a grey icon, a title, one line,
 * and the button that fills it ("Add Course").
 */
import type { ReactNode } from "react";

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon?: ReactNode;
  title: string;
  text?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      {icon && <span aria-hidden className="mb-1 text-ink-3 [&_svg]:h-10 [&_svg]:w-10">{icon}</span>}
      <p className="text-headline text-ink">{title}</p>
      {text && <p className="max-w-xs text-subhead text-ink-2">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
