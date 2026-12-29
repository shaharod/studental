"use client";
/**
 * "‹ Back" on the Privacy Policy and Terms: returns to the page they were opened from.
 *  - Opened in the same tab: the browser's own Back, so nothing about that page is put in the address.
 *  - Opened in a new tab (sign-up form, consent window): closes the tab; the app is still open behind it.
 *  - Opened directly (a typed address, a link from another site): Home, or Log In when logged out.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { APP_ROUTES } from "@/lib/app-routes";
import { iconButtonClass } from "@/components/ui/button";
import { ChevronLeftIcon } from "@/components/ui/icons";
import { useT } from "@/lib/i18n/client";

/** Is there a page of this app to go back to? (Older browsers only know how many pages the tab has had.) */
function canGoBack(): boolean {
  const nav = (window as { navigation?: { canGoBack?: boolean } }).navigation;
  return nav?.canGoBack ?? window.history.length > 1;
}

export function LegalBackLink() {
  const router = useRouter();
  const t = useT();
  const goBack = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; // "open in a new tab" stays a normal link
    e.preventDefault();
    if (canGoBack()) return router.back();
    window.close(); // the browser ignores this unless the tab was opened just for this page
    if (!window.closed) router.push(APP_ROUTES.home);
  };
  return (
    <Link
      href={APP_ROUTES.home}
      prefetch={false}
      onClick={goBack}
      aria-label={t.legal.back}
      title={t.legal.back}
      className={`self-start ${iconButtonClass("neutral")}`}
    >
      <span className="sd-flip-rtl flex -translate-x-px rtl:translate-x-px">
        <ChevronLeftIcon size={20} />
      </span>
    </Link>
  );
}
