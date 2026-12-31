import { LegalLinks } from "@/components/legal/legal-links";
import { WipeNames } from "@/components/patients/wipe-names";
import { PublicPage } from "@/components/public-page";
import { Icon } from "@/components/ui/icons";
import { appConfig } from "@/config/app.config";
import { getT } from "@/lib/i18n/server";

// Shared frame for login, sign-up and login-code pages: the tooth, the app's name, then the page's white card (computers:
// everything in one card in the middle). The "(auth)" folder name is a group: it organizes files without appearing in the URL.
export default async function AuthLayout({ children }: LayoutProps<"/">) {
  const t = await getT();
  return (
    <PublicPage footer={<LegalLinks />}>
      {!appConfig.patients.namesOn && <WipeNames dbName={appConfig.patients.localDbName} />}
      <div className="flex w-full flex-col gap-4 lg:sd-lone-card lg:w-100 lg:gap-3.5 lg:px-8 lg:pt-8 lg:pb-6.5">
        <div className="mb-2.5 flex flex-col items-center gap-2.5 text-center lg:mb-0">
          <span className="flex h-19 w-19 items-center justify-center rounded-[22px] bg-accent-tint text-link lg:h-16 lg:w-16 lg:rounded-[18px]">
            <Icon name="toothMark" size={42} />
          </span>
          <h1 className="text-3xl leading-[1.15] font-bold tracking-tight text-ink lg:text-[1.625rem]">{appConfig.pwa.shortName}</h1>
          <span className="-mt-1 text-subhead text-ink-2">{t.auth.tagline}</span>
        </div>
        {children}
      </div>
    </PublicPage>
  );
}
