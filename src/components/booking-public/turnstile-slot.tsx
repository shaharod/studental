"use client";
/**
 * The Turnstile human check (security.turnstileOn). Shown on the confirm step. Gives the page a
 * one-time token (onToken), or null when it expires or fails. A token works ONCE: after any
 * Request (also "taken"), remount this (change its `key`) to get a fresh one.
 * Props come from turnstileWidgetProps() (src/lib/security/turnstile-widget.ts) on the server.
 */
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import type { TurnstileWidgetProps } from "@/lib/security/turnstile-widget";

type TurnstileApi = {
  render: (el: HTMLElement, o: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export function TurnstileSlot({ widget, onToken }: { widget: TurnstileWidgetProps; onToken: (token: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(() => typeof window !== "undefined" && Boolean(window.turnstile));
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  });

  useEffect(() => {
    if (!ready || !box.current || !window.turnstile) return;
    const id = window.turnstile.render(box.current, {
      sitekey: widget.siteKey,
      action: widget.action,
      size: "flexible",
      appearance: "interaction-only", // invisible unless Cloudflare needs a tap
      callback: (t: string) => onTokenRef.current(t),
      "expired-callback": () => onTokenRef.current(null),
      "error-callback": () => onTokenRef.current(null),
    });
    return () => {
      window.turnstile?.remove(id);
      onTokenRef.current(null);
    };
  }, [ready, widget.siteKey, widget.action]);

  return (
    <>
      <Script src={widget.scriptSrc} nonce={widget.nonce} strategy="afterInteractive" onReady={() => setReady(true)} />
      <div ref={box} />
    </>
  );
}
