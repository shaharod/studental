"use client";
/**
 * One schedule notice: the sentence, when it arrived (small grey), and its buttons.
 * Answered (`past`): the outcome word instead; a "Not Now" one still offers Open the Same while
 * that is possible. `NoticeBody` is the content alone (the Inbox's opened message, M2-H);
 * `NoticeCard` puts it in a list row.
 */
import { useState } from "react";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { Button } from "@/components/ui/dialog";
import {
  OUTCOME_WORD,
  arrivedText,
  buttonLabel,
  noticeButtons,
  noticeSentence,
  resultLine,
  type NoticeButton,
  type NoticeTextOptions,
} from "@/lib/schedule/notice-text";
import type { NoticeOutcome, ScheduleNotice } from "@/lib/schedule/types";
import { dismissNotice, matchRemoval, openTheSame } from "@/server/schedule/actions";

/** Soft colors for the outcome word, like the Booking archive: light green when I did something, grey otherwise. */
const GREEN = "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300";
const GREY = "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
const OUTCOME_COLOR: Record<NoticeOutcome, string> = {
  opened_same: GREEN,
  removed_mine: GREEN,
  stopped_showing: GREEN,
  ok: GREY,
  not_now: GREY,
};

type NoticeProps = {
  notice: ScheduleNotice;
  text: NoticeTextOptions;
  /** A button worked: its result line. */
  onAnswered: (line: string) => void;
  past?: boolean;
};

export function NoticeCard(props: NoticeProps) {
  return (
    <li className="relative py-2.5 after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700">
      <NoticeBody {...props} />
    </li>
  );
}

export function NoticeBody({
  notice: n,
  text,
  onAnswered,
  past = false,
}: NoticeProps) {
  const { guard } = useNeedsInternet();
  const [busy, setBusy] = useState<NoticeButton | null>(null);
  const [error, setError] = useState<string | null>(null);

  const buttons: NoticeButton[] = past ? (n.outcome === "not_now" && n.canOpenSame ? ["open_same"] : []) : noticeButtons(n);

  const run = async (b: NoticeButton) => {
    setBusy(b);
    setError(null);
    try {
      if (b === "open_same") {
        const r = await openTheSame(n.id);
        if (!r.ok) return setError(r.error);
        onAnswered(resultLine(b, n.actorName, r.data));
      } else if (b === "remove_mine" || b === "stop_showing") {
        const r = await matchRemoval(n.id);
        if (!r.ok) return setError(r.error);
        onAnswered(resultLine(b, n.actorName, undefined, r.data));
      } else {
        const r = await dismissNotice(n.id, b);
        if (!r.ok) return setError(r.error);
        onAnswered(resultLine(b, n.actorName));
      }
    } catch {
      setError("Couldn't reach the server. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <div className="flex items-start gap-3">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span>{noticeSentence(n, text)}</span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">{arrivedText(n.createdAt, text)}</span>
        </span>
        {past && n.outcome && (
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${OUTCOME_COLOR[n.outcome]}`}>{OUTCOME_WORD[n.outcome]}</span>
        )}
      </div>
      {buttons.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {buttons.map((b) => {
            const label = buttonLabel(b, n.actorName);
            return (
              <Button
                key={b}
                size="small"
                variant={b === "open_same" ? "primary" : b === "remove_mine" ? "danger" : "secondary"}
                onClick={() => void run(b)}
                {...guard(label, busy !== null)}
              >
                {label}
              </Button>
            );
          })}
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
