import type { Metadata } from "next";
import { BookingView } from "@/components/booking-public/booking-view";
import { looksLikeToken } from "@/components/booking-public/format";
import { appConfig } from "@/config/app.config";
import type { PublicBooking } from "@/lib/booking/types";
import { turnstileWidgetProps } from "@/lib/security/turnstile-widget";
import { formatLocaleOf, getLocale, getT } from "@/lib/i18n/server";
import { getPublicBooking } from "@/server/admin/booking";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await getT()).bookingPublic.titleNoName,
    // A private link: search engines must not list it.
    robots: { index: false, follow: false },
  };
}

export default async function PublicBookingPage({ params }: PageProps<"/b/[token]">) {
  const { token } = await params;
  // A code that can't be real looks the same as a cancelled one, without asking the database.
  const booking: PublicBooking = looksLikeToken(token, appConfig.booking.tokenBytes)
    ? await getPublicBooking(token)
    : { state: "inactive", ownerName: null };
  // The human check (null when it is off or has no site key).
  const widget = await turnstileWidgetProps();
  const { calendar } = appConfig;
  return (
    <BookingView
      token={token}
      booking={booking}
      now={new Date().toISOString()}
      widget={widget}
      settings={{
        timeZone: calendar.timeZone,
        // The patient's own language (browser, or the switch at the bottom).
        formatLocale: formatLocaleOf(await getLocale()),
        fileUrlKeepMs: calendar.addToCalendar.fileUrlKeepMs,
      }}
    />
  );
}
