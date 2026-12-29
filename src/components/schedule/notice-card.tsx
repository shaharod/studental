"use client";
/**
 * One schedule notice: the sentence, when it arrived (small grey), and its buttons.
 * No OK button (user, 2026-12-22): opening the message means it was read. An answered one shows
 * its outcome word; Open the Same stays while the server says it is possible (`canOpenSame`). Shown in the Inbox's opened message (M2-H); after an answer the Inbox goes back
 * to its list, where the row shows the outcome word (no result line here).
 */
import { useT } from "@/lib/i18n/client";
import { useState } from "react";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { Button } from "@/components/ui/button";
import {
  arrivedText,
  buttonLabel,
  noticeButtons,
  noticeSentence,
  outcomeWord,
  type NoticeButton,
  type NoticeTextOptions,
} from "@/lib/schedule/notice-text";
import type { NoticeOutcome, ScheduleNotice } from "@/lib/schedule/types";
import { matchRemoval, openTheSame } from "@/server/schedule/actions";

/** Soft colors for the outcome word, like the Booking archive: light green when I did something, grey otherwise. */
const GREEN = "bg-tile-green/20 text-ink";
const GREY = "bg-fill text-ink";
const OUTCOME_COLOR: Record<NoticeOutcome, string> = {
  opened_same: GREEN,
  removed_mine: GREEN,
  stopped_showing: GREEN,
  ok: GREY, // old answers; no word is shown
};

type NoticeProps = {
  notice: ScheduleNotice;
  text: NoticeTextOptions;
  /** A button worked (the Inbox goes back to its list). A failed one stays here with its error. */
  onAnswered: () => void;
  past?: boolean;
  /** The open message's header already says when it arrived (the Inbox page): don't repeat it. */
  hideArrived?: boolean;
};

export function NoticeBody({
  notice: n,
  text,
  onAnswered,
  past = false,
  hideArrived = false,
}: NoticeProps) {
  const t = useT();
  const { guard } = useNeedsInternet();
  const [busy, setBusy] = useState<NoticeButton | null>(null);
  const [error, setError] = useState<string | null>(null);

  const buttons: NoticeButton[] = past ? (n.canOpenSame ? ["open_same"] : []) : noticeButtons(n);

  const run = async (b: NoticeButton) => {
    setBusy(b);
    setError(null);
    try {
      if (b === "open_same") {
        const r = await openTheSame(n.id);
        if (!r.ok) return setError(r.error);
        onAnswered();
      } else if (b === "remove_mine" || b === "stop_showing") {
        const r = await matchRemoval(n.id);
        if (!r.ok) return setError(r.error);
        onAnswered();
      }
    } catch {
      setError(t.common.serverUnreachable);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-3 text-subhead text-ink">
      <div className="flex items-start gap-3">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span>{noticeSentence(n, text)}</span>
          {!hideArrived && <span className="text-footnote text-ink-2">{arrivedText(n.createdAt, text)}</span>}
        </span>
        {past && n.outcome && outcomeWord(n.outcome, t.notices) && (
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-caption font-medium ${OUTCOME_COLOR[n.outcome]}`}>{outcomeWord(n.outcome, t.notices)}</span>
        )}
      </div>
      {buttons.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {buttons.map((b) => {
            const label = buttonLabel(b, n.actorName, t.notices);
            return (
              <Button
                key={b}
                size="small"
                variant={b === "open_same" ? "filled" : b === "remove_mine" ? "destructive" : "tinted"}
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
        <p role="alert" className="text-footnote text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
