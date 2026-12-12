"use client";
/** The page links under the greeting. The current page is underlined. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_ROUTES } from "@/lib/app-routes";

const LINKS = [
  { href: APP_ROUTES.home, label: "Home" },
  { href: APP_ROUTES.calendar, label: "Calendar" },
  { href: APP_ROUTES.patients, label: "My Patients" },
  { href: APP_ROUTES.courses, label: "Courses" },
  { href: APP_ROUTES.account, label: "Account" },
];

export function AppNav() {
  const path = usePathname();
  return (
    <nav className="flex justify-between border-b sm:justify-start sm:gap-6 border-zinc-200 dark:border-zinc-800">
      {LINKS.map((l) => {
        // A page under a link (e.g. one patient under My Patients) keeps that link underlined.
        const active = path === l.href || (l.href !== APP_ROUTES.home && path.startsWith(`${l.href}/`));
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px border-b-2 pb-2 text-[15px] ${
              active
                ? "border-zinc-900 font-medium text-zinc-900 dark:border-zinc-100 dark:text-zinc-100"
                : "border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
