"use client";
/**
 * The inbox's Schedule section (M2-D): a partner's changes to slots shared with me, one notice per
 * action. Each card says what changed and offers what fits (Open the Same · Not Now, Remove Mine Too /
 * Stop Showing It to <name> · OK). An answered notice moves to the archive (box icon, closed until
 * tapped), kept schedule.noticeKeepDays days.
 *
 * Mounted only while the inbox is open, so the notices load when it opens (not on every page) and
 * again after each answer. Offline: the last copy saved on this device, buttons turned off.
 */
import { useEffect, useRef, useState } from "react";
import { NoticeCard } from "@/components/schedule/notice-card";
import { useConnection } from "@/components/offline/connection";
import { ArchiveIcon } from "@/components/ui/icons";
import type { CalendarSettings } from "@/lib/calendar/types";
import { withOfflineCopy } from "@/lib/offline/copy";
import type { NoticeTextOptions } from "@/lib/schedule/notice-text";
import type { ScheduleNotices } from "@/lib/schedule/types";
import { listScheduleNotices } from "@/server/schedule/actions";
import { SectionHeading } from "@/components/schedule/notice-heading";

type State = { kind: "loading" } | { kind: "ok"; data: ScheduleNotices } | { kind: "error"; message: string };

export function ScheduleSection({
  userId,
  settings,
  now,
  onAnswered,
}: {
  userId: string;
  settings: CalendarSettings;
  /** The page's time (ISO): years are written only when they aren't this year. */
  now: string;
  /** After an answer changed something on the server: refresh the page (count, calendar). */
  onAnswered: () => void;
}) {
  const [state, setState] = useState<State>({ kind: "loading" });
  /** The line after the last answer ("Opened 4 slots."). */
  const [result, setResult] = useState<string | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const { reportCopy } = useConnection();
  /** Only the newest load may write (a slow older answer must not overwrite a newer one). */
  const loadSeq = useRef(0);

  const load = async () => {
    const seq = ++loadSeq.current;
    try {
      const res = await withOfflineCopy(userId, "schedule:notices", listScheduleNotices);
      if (seq !== loadSeq.current) return;
      if (res.ok && res.savedAt !== null) reportCopy(res.savedAt);
      setState(res.ok ? { kind: "ok", data: res.data } : { kind: "error", message: res.error });
    } catch {
      if (seq === loadSeq.current) setState({ kind: "error", message: "Couldn't load schedule notices." });
    }
  };
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  useEffect(() => {
    void loadRef.current();
  }, []);

  const text: NoticeTextOptions = {
    timeZone: settings.timeZone,
    locale: settings.formatLocale,
    now,
    maxGroups: settings.schedule.noticeTextMaxGroups,
  };
  const answered = (line: string) => {
    setResult(line);
    void load();
    onAnswered();
  };

  const current = state.kind === "ok" ? state.data.current : [];
  const past = state.kind === "ok" ? state.data.past : [];

  return (
    <section aria-labelledby="schedule-heading" className="flex flex-col gap-2">
      <SectionHeading id="schedule-heading" title="Schedule" count={state.kind === "ok" ? current.length : null} />
      {result && (
        <p role="status" className="text-sm text-zinc-700 dark:text-zinc-300">
          {result}
        </p>
      )}
      {state.kind === "loading" && <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>}
      {state.kind === "error" && (
        <p role="alert" className="text-sm text-zinc-600 dark:text-zinc-400">
          {state.message}
        </p>
      )}
      {state.kind === "ok" && current.length === 0 && <p className="text-sm text-zinc-500 dark:text-zinc-400">Nothing new</p>}
      {current.length > 0 && (
        <ul className="flex flex-col">
          {current.map((n) => (
            <NoticeCard key={n.id} notice={n} text={text} onAnswered={answered} />
          ))}
        </ul>
      )}

      <div className="mt-2 flex flex-col items-start gap-1">
        <button
          type="button"
          onClick={() => setArchiveOpen((o) => !o)}
          aria-expanded={archiveOpen}
          aria-controls="past-notices"
          aria-label="Past schedule notices"
          title="Past Schedule Notices"
          className="-m-1 flex items-center gap-1 rounded-md p-1 text-zinc-600 dark:text-zinc-400"
        >
          <ArchiveIcon />
          <span aria-hidden className="inline-block text-lg leading-none transition-transform" style={{ transform: archiveOpen ? "rotate(90deg)" : "none" }}>
            ›
          </span>
        </button>
        <p className="text-xs italic text-zinc-400 dark:text-zinc-500">Archive · saved for {settings.schedule.noticeKeepDays} days</p>
      </div>
      {archiveOpen && (
        <section id="past-notices" aria-label="Past schedule notices">
          {state.kind === "ok" && past.length === 0 && <p className="py-2 text-sm text-zinc-500 dark:text-zinc-400">No past notices.</p>}
          {past.length > 0 && (
            <ul className="flex flex-col">
              {past.map((n) => (
                <NoticeCard key={n.id} notice={n} text={text} onAnswered={answered} past />
              ))}
            </ul>
          )}
        </section>
      )}
    </section>
  );
}
