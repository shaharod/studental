import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { appConfig } from "@/config/app.config";
import { ROUTES } from "@/lib/auth/routes";
import { privacyPolicy } from "@/lib/legal/texts";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  const { contactEmail, updatedOn } = appConfig.legal;
  return <LegalPage text={privacyPolicy(contactEmail)} updatedOn={updatedOn} other={{ href: ROUTES.terms, label: "Terms" }} />;
}
