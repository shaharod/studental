/**
 * Offline changes (O2): sends ONE change to the server (the matching server action).
 * Owner: o2-engine. Contract: docs/o2-contract.md. STAND-IN until o2-engine replaces the body.
 *
 * Throws when the server can't be reached (like any server action call); an answer with an
 * error comes back as { ok: false }.
 */
import type { ActionResult } from "@/lib/calendar/types";
import type { OutboxChange, OutboxResultData } from "./types";
import { approveBookingRequest, declineBookingRequest } from "@/server/booking/actions";
import { logProcedure } from "@/server/courses/actions";

export async function sendChange<K extends OutboxChange["kind"]>(
  change: Extract<OutboxChange, { kind: K }>,
): Promise<ActionResult<OutboxResultData[K]>> {
  const c = change as OutboxChange;
  switch (c.kind) {
    case "approveRequest":
      return (await approveBookingRequest(c.appointmentId)) as ActionResult<OutboxResultData[K]>;
    case "declineRequest":
      return (await declineBookingRequest(c.appointmentId)) as ActionResult<OutboxResultData[K]>;
    case "logProcedure":
      return (await logProcedure(c.requirementId, c.performedOn, c.asRole, c.entryId)) as ActionResult<OutboxResultData[K]>;
  }
}
