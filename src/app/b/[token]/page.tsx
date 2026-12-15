import type { Metadata } from "next";
import { BookingView } from "@/components/booking-public/booking-view";
import { looksLikeToken } from "@/components/booking-public/format";
import { appConfig } from "@/config/app.config";
import type { PublicBooking } from "@/lib/booking/types";
import { getPublicBooking } from "@/server/admin/booking";

export const metadata: Metadata = {
  title: "Your Appointment",
  // A private link: search engines must not list it.
  robots: { index: false, follow: false },
};

export default async function PublicBookingPage({ params }: PageProps<"/b/[token]">) {
  const { token } = await params;
  // A code that can't be real looks the same as a cancelled one, without asking the database.
  const booking: PublicBooking = looksLikeToken(token, appConfig.booking.tokenBytes)
    ? await getPublicBooking(token)
    : { state: "inactive", ownerName: null };
  const { calendar, i18n, security } = appConfig;
  return (
    <BookingView
      token={token}
      booking={booking}
      now={new Date().toISOString()}
      settings={{
        timeZone: calendar.timeZone,
        formatLocale: i18n.formatLocale[i18n.defaultLocale],
        turnstileOn: security.turnstileOn,
      }}
    />
  );
}
