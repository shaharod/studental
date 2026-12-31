import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { appConfig } from "@/config/app.config";
import { ROUTES } from "@/lib/auth/routes";
import { terms } from "@/lib/legal/texts";
import { getLocale, getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).legal.terms };
}

export default async function TermsPage() {
  const { contactEmail, updatedOn } = appConfig.legal;
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  return <LegalPage text={terms(contactEmail, locale, appConfig.patients.namesOn)} updatedOn={updatedOn} other={{ href: ROUTES.privacy, label: t.legal.privacy }} />;
}
