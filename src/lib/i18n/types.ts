/**
 * Hebrew + English (HE stage). Shapes shared by the catalog, the server helpers and the browser hooks.
 * A plain module: no server or browser code, so both sides can import it.
 */

/** The app's languages (appConfig.i18n.locales). */
export type Locale = "he" | "en";

/** How Hebrew addresses the user ("Address me as" in Account Settings). null = not chosen: neutral wording. */
export type AddressAs = "m" | "f" | null;

/**
 * A Hebrew text that differs by how the user is addressed: male, female, neutral (not chosen yet,
 * and on the patient's booking page, which has no profile). English never needs it.
 */
export type Gendered = { readonly m: string; readonly f: string; readonly n: string };

/**
 * The Hebrew side of an area: exactly the English side's keys (a missing or extra key fails the
 * typecheck); every text may also be a Gendered, every text function may return one.
 */
export type HebrewOf<T> = {
  [K in keyof T]: T[K] extends string
    ? string | Gendered
    : T[K] extends (...args: infer A) => string
      ? (...args: A) => string | Gendered
      : HebrewOf<T[K]>;
};
