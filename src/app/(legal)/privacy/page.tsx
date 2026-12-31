import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { appConfig } from "@/config/app.config";
import { ROUTES } from "@/lib/auth/routes";
import { privacyPolicy } from "@/lib/legal/texts";
import { getLocale, getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).legal.privacy };
}

export default async function PrivacyPage() {
  const { contactEmail, updatedOn } = appConfig.legal;
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  return <LegalPage text={privacyPolicy(contactEmail, locale, appConfig.patients.namesOn)} updatedOn={updatedOn} other={{ href: ROUTES.terms, label: t.legal.terms }} />;
}
