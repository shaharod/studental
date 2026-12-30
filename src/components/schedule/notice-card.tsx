"use client";
/**
 * An opened schedule notice (the Inbox): one row per slot that repeats or day, then only the button that
 * applies. A renamed partner, a new device and Start Over have no times: their sentence instead.
 * No OK button (user, 2026-12-22): opening the message means it was read. An answered one shows its
 * outcome word; Open the Same stays while the server says it is possible (`canOpenSame`). After an answer
 * the Inbox goes back to its list, where the row shows the outcome word.
 */
import { useState } from "react";
import { WordPill } from "@/components/inbox/status-pill";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { bigButtonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icons";
import { InfoRow, InfoRows } from "@/components/ui/info-rows";
import { useT } from "@/lib/i18n/client";
import { buttonLabel, noticeButtons, noticeSentence, outcomeWord, slotRows, type NoticeButton, type NoticeTextOptions } from "@/lib/schedule/notice-text";
import type { ScheduleNotice, Span } from "@/lib/schedule/types";
import { matchRemoval, openTheSame } from "@/server/schedule/actions";

export function NoticeBody({
  notice: n,
  text,
  onAnswered,
}: {
  notice: ScheduleNotice;
  text: NoticeTextOptions;
  /** A button worked (the Inbox goes back to its list). A failed one stays here with its error. */
  onAnswered: () => void;
}) {
  const t = useT();
  const { guard } = useNeedsInternet();
  const [busy, setBusy] = useState<NoticeButton | null>(null);
  const [error, setError] = useState<string | null>(null);

  const answered = n.outcome !== null;
  const buttons: NoticeButton[] = answered ? (n.canOpenSame ? ["open_same"] : []) : noticeButtons(n);
  const outcome = n.outcome && outcomeWord(n.outcome, t.notices);
  const both = n.opened.length > 0 && n.removed.length > 0;

  const run = async (b: NoticeButton) => {
    setBusy(b);
    setError(null);
    try {
      const r = b === "open_same" ? await openTheSame(n.id) : await matchRemoval(n.id);
      if (!r.ok) return setError(r.error);
      onAnswered();
    } catch {
      setError(t.common.serverUnreachable);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-3.5">
      {n.opened.length + n.removed.length === 0 ? (
        <Card className="p-3.5 text-body text-ink">{noticeSentence(n, text)}</Card>
      ) : (
        <>
          <Slots title={both ? t.notices.openedTitle : undefined} spans={n.opened} text={text} />
          <Slots title={both ? t.notices.removedTitle : undefined} spans={n.removed} text={text} />
        </>
      )}
      {outcome && (
        <p className="px-1">
          <WordPill word={outcome} />
        </p>
      )}
      {buttons.map((b) => {
        const label = buttonLabel(b, n.actorName, t.notices);
        return (
          <button
            key={b}
            type="button"
            onClick={() => void run(b)}
            className={bigButtonClass(b === "open_same" ? "filled" : b === "remove_mine" ? "danger" : "grey")}
            {...guard(label, busy !== null)}
          >
            <Icon name={b === "open_same" ? "calendarPlus" : "calendarX"} />
            <span className="sd-press-text">{label}</span>
          </button>
        );
      })}
      {error && (
        <p role="alert" className="px-1 text-footnote text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function Slots({ title, spans, text }: { title?: string; spans: Span[]; text: NoticeTextOptions }) {
  const t = useT();
  if (spans.length === 0) return null;
  return (
    <section className="flex flex-col gap-1.5">
      {title && <h3 className="px-1 text-footnote font-semibold text-ink-2">{title}</h3>}
      <InfoRows>
        {slotRows(spans, text).map((r) => (
          <InfoRow key={`${r.title} ${r.detail}`} icon={r.repeats ? "clock" : "calendar"} label={t.inbox.booking.when} detail={r.detail}>
            {r.title}
          </InfoRow>
        ))}
      </InfoRows>
    </section>
  );
}
