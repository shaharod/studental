/**
 * What the public booking page needs to show the Turnstile widget, or null when the check is off
 * (security.turnstileOn false, or no NEXT_PUBLIC_TURNSTILE_SITE_KEY). Server only: it reads this
 * request's CSP nonce (src/proxy.ts), which the widget's <Script> must carry.
 */
import "server-only";
import { headers } from "next/headers";
import { appConfig } from "@/config/app.config";
import { TURNSTILE_ACTION } from "./turnstile";

export type TurnstileWidgetProps = {
  siteKey: string;
  /** The widget script, explicit rendering (the component calls turnstile.render itself). */
  scriptSrc: string;
  nonce: string;
  action: string;
};

export async function turnstileWidgetProps(): Promise<TurnstileWidgetProps | null> {
  const { turnstileOn, turnstile } = appConfig.security;
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
  if (!turnstileOn) return null;
  if (!siteKey) {
    console.error("security.turnstileOn but NEXT_PUBLIC_TURNSTILE_SITE_KEY is not set");
    return null;
  }
  const nonce = (await headers()).get("x-nonce") ?? "";
  const scriptSrc = `${turnstile.scriptUrl}?render=explicit`;
  return { siteKey, scriptSrc, nonce, action: TURNSTILE_ACTION };
}
