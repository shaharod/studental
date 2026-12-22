import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { appConfig } from "@/config/app.config";
import { ROUTES } from "@/lib/auth/routes";
import { terms } from "@/lib/legal/texts";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  const { contactEmail, updatedOn } = appConfig.legal;
  return <LegalPage text={terms(contactEmail)} updatedOn={updatedOn} other={{ href: ROUTES.privacy, label: "Privacy Policy" }} />;
}
