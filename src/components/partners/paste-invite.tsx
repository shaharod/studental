"use client";
/**
 * Join a Partner: paste the link my partner sent, then "Join" opens the join page (which asks
 * "Add <name> as a Partner?"). Useful in the installed app: tapping the link itself opens the
 * browser instead (on an iPhone, Safari, where you may not be logged in).
 */
import { useRouter } from "next/navigation";
import { RequiredMark } from "@/components/ui/form";
import { useState } from "react";
import { Button } from "@/components/ui/dialog";
import { joinRoute, tokenFromText } from "@/lib/partners/invite";

export function PasteInvite() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  function go(e: React.FormEvent) {
    e.preventDefault();
    const token = tokenFromText(text);
    if (!token) return setError("That doesn't look like an invite link. Copy the whole link and paste it again.");
    router.push(joinRoute(token));
  }

  return (
    <form onSubmit={go} className="flex flex-col gap-3">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Paste the invite link your partner sent you. It works once, for a few minutes.
      </p>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">
          Invite link
          <RequiredMark />
        </span>
        <input
          value={text}
          required
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          dir="ltr"
          className="rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-900"
        />
      </label>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      <Button type="submit" variant="primary" size="small" disabled={text.trim() === ""}>Join</Button>
    </form>
  );
}
