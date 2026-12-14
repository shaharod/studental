"use client";
/**
 * Add a Partner: makes a one-time invite link as soon as the screen opens, with Copy and Share.
 * The link works once and expires after a few minutes (config invite.expiryMin). While the
 * screen is open it checks every few seconds whether someone new has joined (a partner not in
 * knownPartnerIds, my partners when the screen opened), and says so.
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/dialog";
import { CheckIcon, CopyIcon, ShareIcon } from "@/components/ui/icons";
import { inviteLink, minutesLeft } from "@/lib/partners/invite";
import { createInvite, getPartnerState } from "@/server/partners/actions";

type Invite = { link: string; expiresAtMs: number };

export function InviteLink({ joinCheckSec, partnersHref, knownPartnerIds }: {
  joinCheckSec: number;
  partnersHref: string;
  knownPartnerIds: string[];
}) {
  const [invite, setInvite] = useState<Invite | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [joined, setJoined] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // The share sheet exists on phones (and some computers); the server never has it.
  const canShare = useSyncExternalStore(
    () => () => {},
    () => typeof navigator.share === "function",
    () => false,
  );
  const started = useRef(false);
  // My partners when the screen opened (kept in a ref: the page may pass a new list on refresh).
  const known = useRef(new Set(knownPartnerIds));

  const makeInvite = useCallback(async () => {
    setError(null);
    setCopied(false);
    const r = await createInvite();
    if (!r.ok) return setError(r.error);
    setInvite({ link: inviteLink(window.location.origin, r.data.token), expiresAtMs: Date.parse(r.data.expiresAt) });
    setNow(Date.now());
  }, []);

  // One invite when the screen opens (the ref stops a second one in React's development double run).
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void makeInvite();
  }, [makeInvite]);

  // Has my partner joined? (and the minutes left, refreshed at the same time)
  useEffect(() => {
    if (!invite || joined) return;
    const timer = window.setInterval(async () => {
      setNow(Date.now());
      const r = await getPartnerState();
      const added = r.ok ? r.data.partners.find((p) => !known.current.has(p.id)) : undefined;
      if (added) setJoined(added.name);
    }, joinCheckSec * 1000);
    return () => window.clearInterval(timer);
  }, [invite, joined, joinCheckSec]);

  async function copy() {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(invite.link);
      setCopied(true);
    } catch {
      setError("Couldn't copy here. Select the link and copy it by hand.");
    }
  }

  async function share() {
    if (!invite) return;
    try {
      await navigator.share({ title: "Join me on Studental", url: invite.link });
    } catch {
      // Closed the share sheet: nothing to do.
    }
  }

  if (joined) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="flex items-center gap-2 text-lg font-semibold">
          {joined} joined <CheckIcon />
        </p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">You&apos;re now partners: you can see the open slots you share and book together.</p>
        <Link href={partnersHref} className="self-start text-sm underline">Done</Link>
      </div>
    );
  }

  const left = invite ? minutesLeft(invite.expiresAtMs, now) : null;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Send this link to your partner. They open it, log in or sign up, and become your partner.
      </p>
      {invite && left !== null && (
        <>
          <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-3 dark:bg-zinc-800" dir="ltr">
            <p aria-label="Invite link" className="flex-1 font-mono text-sm break-all select-all">
              {invite.link}
            </p>
            <button
              type="button"
              onClick={copy}
              aria-label={copied ? "Copied" : "Copy link"}
              title={copied ? "Copied" : "Copy link"}
              className="shrink-0 rounded-md p-2 text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
            </button>
            {canShare && (
              <button
                type="button"
                onClick={share}
                aria-label="Share link"
                title="Share link"
                className="shrink-0 rounded-md p-2 text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                <ShareIcon />
              </button>
            )}
          </div>
          {copied && <p role="status" className="text-right text-xs text-zinc-600 dark:text-zinc-400">Copied</p>}
          <p className="text-xs text-zinc-500 italic dark:text-zinc-400">
            Works once. Expires in {left === 1 ? "1 minute" : `${left} minutes`}.
          </p>
        </>
      )}
      {invite && left === null && (
        <div className="flex flex-col gap-2">
          <p className="text-sm">This link has expired.</p>
          <Button size="small" onClick={makeInvite}>New Link</Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
    </div>
  );
}
