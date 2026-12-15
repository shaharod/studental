"use client";
/**
 * The place for the invisible "are you a human" check (Cloudflare Turnstile), shown only when
 * security.turnstileOn. booking-safety decides how the widget plugs in; until then this is an
 * empty box. When the widget gives a token, call onToken(token); the Request sends it to the
 * server, where guardPublicRequest checks it.
 */
export function TurnstileSlot({ onToken }: { onToken: (token: string | null) => void }) {
  void onToken;
  return <div data-turnstile-slot className="min-h-0" />;
}
