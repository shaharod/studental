import type { Metadata } from "next";

// The patient's booking page is not our app for them: no install file (manifest), no home-screen
// icon or "open full screen" tags. (Replaces the root layout's values for /b/… only.)
export const metadata: Metadata = {
  manifest: null,
  icons: null,
  appleWebApp: null,
};

// The page's frame is components/booking-public/booking-frame.tsx (it needs the link's student, for the colors).
export default function PublicBookingLayout({ children }: LayoutProps<"/b">) {
  return children;
}
