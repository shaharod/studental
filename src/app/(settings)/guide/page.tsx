import Link from "next/link";
import { DownloadIcon } from "@/components/ui/icons";
import { appConfig } from "@/config/app.config";
import { SETTINGS_FROM, settingsBackPath } from "@/lib/app-routes";
import { GUIDE_BODY } from "@/lib/guide/body.generated";
import { guideHtml } from "@/lib/guide/render";
import "./guide.css";

// The user guide inside the app (the book icon in the header): the same text and pictures as the PDF,
// as one scrollable phone-sized page. "‹ Back" and the download icon stay pinned at the top, and under them
// the line of the chapter being read ("CHAPTER 9 · ↑ Contents"). The download icon gets the ready-made PDF (made by `npm run manual:build`
// and published with the app, never made on the phone). "‹ Back" returns to the page it was opened from.
export default async function GuidePage({ searchParams }: PageProps<"/guide">) {
  const back = settingsBackPath((await searchParams)[SETTINGS_FROM]);
  const { filesPath, pdfFileName } = appConfig.guide;
  return (
    <div className="sd-guide-page mx-auto flex w-full max-w-xl flex-col gap-2">
      {/* Pinned at the top while scrolling (guide.css): ‹ Back and the download icon. */}
      <div className="sd-guide-bar flex items-center justify-between">
        <Link
          href={back}
          className="flex items-center gap-1 text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <span aria-hidden className="text-lg leading-none">‹</span> Back
        </Link>
        <a
          href={`${filesPath}/${pdfFileName}`}
          download
          aria-label="Download the guide (PDF)"
          title="Download PDF"
          className="-m-1 rounded-md p-1 text-zinc-700 dark:text-zinc-300"
        >
          <DownloadIcon />
        </a>
      </div>
      <h2 className="mb-2 text-xl font-semibold">User Guide</h2>
      {/* Our own text from docs/manual/manual.html (in the repository), not anything a user typed. */}
      <article className="sd-guide" dangerouslySetInnerHTML={{ __html: guideHtml(GUIDE_BODY) }} />
    </div>
  );
}
