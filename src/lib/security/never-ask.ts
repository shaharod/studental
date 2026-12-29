/**
 * Anti-scam (M5 L1): the same words everywhere a password is typed
 * (login, sign-up, password screens; the auth emails say the same in their own templates).
 * The words live in the catalog (`t.email.neverAsk`); this English copy is for old callers.
 */
import { getMessages } from "@/lib/i18n/messages";

export const NEVER_ASK = getMessages("en", null).email.neverAsk;
