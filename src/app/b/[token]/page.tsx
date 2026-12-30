import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { BookingView } from "@/components/booking-public/booking-view";
import { looksLikeToken } from "@/components/booking-public/format";
import { PublicPage } from "@/components/public-page";
import { ROUTES } from "@/lib/auth/routes";
import { appConfig } from "@/config/app.config";
import type { PublicBooking } from "@/lib/booking/types";
import { turnstileWidgetProps } from "@/lib/security/turnstile-widget";
import { formatLocaleOf, getLocale, getT } from "@/lib/i18n/server";
import { pageColorOf, toPalette } from "@/lib/appearance/palettes";
import { getPublicBooking } from "@/server/admin/booking";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await getT()).bookingPublic.titleNoName,
    // A private link: search engines must not list it.
    robots: { index: false, follow: false },
  };
}

/** The phone's status bar in the student's page color (the rest comes from the root layout). */
export async function generateViewport({ params }: PageProps<"/b/[token]">): Promise<Viewport> {
  return { themeColor: pageColorOf(toPalette((await loadBooking((await params).token)).palette)) };
}

/** A code that can't be real looks the same as a cancelled one, without asking the database. */
async function loadBooking(token: string): Promise<PublicBooking> {
  return looksLikeToken(token, appConfig.booking.tokenBytes) ? getPublicBooking(token) : { state: "inactive", ownerName: null };
}

export default async function PublicBookingPage({ params }: PageProps<"/b/[token]">) {
  const { token } = await params;
  const booking = await loadBooking(token);
  // The human check (null when it is off or has no site key).
  const widget = await turnstileWidgetProps();
  const { calendar } = appConfig;
  return (
    <PublicPage
      palette={toPalette(booking.palette)}
      // Phone: the same link is inside the privacy text at the end of the page.
      footer={<Link href={ROUTES.privacy} className="max-lg:hidden">{(await getT()).bookingPublic.privacyPolicy}</Link>}
    >
    <BookingView
      token={token}
      booking={booking}
      now={new Date().toISOString()}
      widget={widget}
      settings={{
        timeZone: calendar.timeZone,
        // The patient's own language (browser, or the language button).
        formatLocale: formatLocaleOf(await getLocale()),
      }}
    />
    </PublicPage>
  );
}
