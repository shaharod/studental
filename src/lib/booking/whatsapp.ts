/**
 * WhatsApp links for booking (M2-F). Built in the browser, from the name and phone stored on
 * this device: they go into the link that opens WhatsApp on the main's phone and never reach our server.
 *
 * A wa.me link needs the number in international form, digits only: an Israeli "050-123 4567"
 * becomes "972501234567" (the leading 0 dropped, the country code put in front).
 */
import { bookingRoute } from "@/lib/app-routes";

/** Where the chat link starts and which country a local number (leading 0) belongs to. */
export type WhatsAppSettings = { url: string; countryCode: string };

/**
 * The phone as wa.me wants it: digits only, international. Null when there is no number.
 *   "050-1234567" -> "972501234567" · "+972 50 123 4567" -> "972501234567" ·
 *   "00972501234567" -> "972501234567" · "+44 20 7946 0000" -> "442079460000"
 */
export function whatsappNumber(phone: string, countryCode: string): string | null {
  const plus = phone.trim().startsWith("+");
  let digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (plus) return digits; // already international
  if (digits.startsWith("00")) return digits.slice(2); // 00 = international prefix
  if (digits.startsWith("0")) digits = digits.slice(1); // local number
  return digits.startsWith(countryCode) ? digits : `${countryCode}${digits}`;
}

/**
 * The link that opens WhatsApp with the message ready. Without a number, WhatsApp asks which
 * chat to send it to.
 */
export function whatsappLink(phone: string, text: string, wa: WhatsAppSettings): string {
  const number = whatsappNumber(phone, wa.countryCode) ?? "";
  return `${wa.url}${number}?text=${encodeURIComponent(text)}`;
}

/** The full link the patient opens: this site's address + /b/<code>. */
export function bookingUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}${bookingRoute(token)}`;
}
