import Image from "next/image";
import { appConfig } from "@/config/app.config";
import { LanguageSwitch } from "@/components/settings/language-switch";
import { iconPath } from "@/lib/pwa/paths";

// Shared frame for login, sign-up and login-code pages: the app icon and name, then white cards on the grey page. The "(auth)" folder name is a
// group: it organizes files without appearing in the URL.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="sd-page-grey mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-4 py-6">
      <div className="mb-2 flex flex-col items-center gap-3">
        {/* The installed app's own icon, already the right size (no resizing by the server). */}
        <Image src={iconPath("apple")} alt="" width={64} height={64} unoptimized priority className="rounded-card" />
        <h1 className="text-title text-ink">{appConfig.pwa.shortName}</h1>
      </div>
      {children}
      <LanguageSwitch locales={appConfig.i18n.locales} />
    </main>
  );
}
