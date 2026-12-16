"use client";
/**
 * The book icon in the header, next to the booking-requests inbox: opens the user guide.
 * The guide's "‹ Back" returns to the page it was opened from.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookIcon } from "@/components/ui/icons";
import { guideRoute } from "@/lib/app-routes";

export function GuideLink({ size }: { size: number }) {
  const here = usePathname();
  return (
    <Link
      href={guideRoute(here)}
      aria-label="User guide"
      title="User Guide"
      className="block rounded-full"
      // Set here, not with style classes, like the inbox icon next to it.
      style={{ color: "var(--foreground)", padding: 4, margin: -4 }}
    >
      <BookIcon size={size} />
    </Link>
  );
}
