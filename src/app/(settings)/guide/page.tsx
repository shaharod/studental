import { BackButton, iconButtonClass } from "@/components/ui/button";
import { FitLine } from "@/components/ui/fit-line";
import { DownloadIcon } from "@/components/ui/icons";
import { appConfig } from "@/config/app.config";
import { SETTINGS_FROM, settingsBackPath } from "@/lib/app-routes";
import { GUIDE_BODY } from "@/lib/guide/body.generated";
import { guideHtml } from "@/lib/guide/render";
import { FitTitles } from "./fit-titles";
import "./guide.css";
import { getT } from "@/lib/i18n/server";

// The user guide inside the app (the book icon in the header): the same text and pictures as the PDF,
// as one long page: a white card on the grey page. "‹ Back" and the download icon stay pinned at the top, and under them
// the line of the chapter being read ("CHAPTER 9 · ↑ Contents"). The download icon gets the ready-made PDF (made by `npm run manual:build`
// and published with the app, never made on the phone). "‹ Back" returns to the page it was opened from.
export default async function GuidePage({ searchParams }: PageProps<"/guide">) {
  const back = settingsBackPath((await searchParams)[SETTINGS_FROM]);
  const { filesPath, pdfFileName } = appConfig.guide;
  const t = await getT();
  return (
    <div className="sd-guide-page sd-page-grey sd-column mx-auto flex w-full max-w-2xl flex-col gap-3">
      {/* Pinned at the top while scrolling (guide.css): ‹ Back and the download icon. */}
      <div className="sd-guide-bar flex items-center justify-between">
        <BackButton href={back} label={t.common.back} />
        <a
          href={`${filesPath}/${pdfFileName}`}
          download
          aria-label={t.ui.guideDownload}
          title={t.ui.guideDownloadShort}
          className={iconButtonClass("neutral")}
        >
          <DownloadIcon />
        </a>
      </div>
      <FitLine className="mb-1 text-large-title text-ink">{t.nav.userGuide}</FitLine>
      {/* Our own text from docs/manual/manual.html (in the repository), not anything a user typed. */}
      <FitTitles>
        <article className="sd-guide rounded-card bg-surface p-5" dangerouslySetInnerHTML={{ __html: guideHtml(GUIDE_BODY) }} />
      </FitTitles>
    </div>
  );
}
