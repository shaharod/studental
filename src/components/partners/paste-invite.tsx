"use client";
/**
 * Join a Partner: paste the link my partner sent, then "Join" opens the join page (which asks
 * "Add <name> as a Partner?"). Useful in the installed app: tapping the link itself opens the
 * browser instead (on an iPhone, Safari, where you may not be logged in).
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SettingsError, SettingsText } from "@/components/settings/settings-parts";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/field";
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
    <form onSubmit={go} className="flex flex-col gap-5">
      <SettingsText>
        Paste the invite link your partner sent you. It works once, for a few minutes.
      </SettingsText>
      <Card className="flex flex-col gap-4 p-4">
        <TextField
          label="Invite link"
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
          className="font-mono"
        />
        {error && <SettingsError>{error}</SettingsError>}
        <Button type="submit" variant="filled" size="small" disabled={text.trim() === ""}>Join</Button>
      </Card>
    </form>
  );
}
