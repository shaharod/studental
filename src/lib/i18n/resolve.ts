/**
 * Turns a catalog (possibly with Gendered texts) into plain texts for one user: each Gendered
 * becomes its m / f / n form, and text functions are wrapped to do the same with what they return.
 */
import type { AddressAs, Gendered } from "./types";

export function isGendered(value: unknown): value is Gendered {
  if (!value || typeof value !== "object") return false;
  const keys = Object.keys(value);
  return (
    keys.length === 3 &&
    ["m", "f", "n"].every((k) => typeof (value as Record<string, unknown>)[k] === "string")
  );
}

/** The form of a text for this user (not chosen = neutral). */
export function pick(text: string | Gendered, addressAs: AddressAs): string {
  return typeof text === "string" ? text : text[addressAs ?? "n"];
}

/** A whole catalog, resolved for one user. `T` is the English shape (plain strings and functions). */
export function resolveMessages<T>(messages: unknown, addressAs: AddressAs): T {
  return walk(messages, addressAs) as T;
}

function walk(value: unknown, addressAs: AddressAs): unknown {
  if (typeof value === "string") return value;
  if (isGendered(value)) return pick(value, addressAs);
  if (typeof value === "function") {
    const fn = value as (...args: unknown[]) => string | Gendered;
    return (...args: unknown[]) => pick(fn(...args), addressAs);
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = walk(v, addressAs);
    return out;
  }
  return value;
}
