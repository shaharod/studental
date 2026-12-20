/**
 * Changing one of my free-time blocks to new times (from the window or by dragging it):
 * add the new times, then remove the parts of the old block that the new times don't cover.
 * visibleTo: who sees the new times (dragging keeps the block's own choice).
 * All calls carry one action id, so partners get one notice for the change (M2-D).
 */
import { outside, type IsoRange } from "@/lib/calendar/free-time";
import type { ActionResult } from "@/lib/calendar/types";
import type { VisibleTo } from "@/lib/calendar/visibility";
import { addAvailability, removeAvailability } from "@/server/calendar/actions";
import { newActionId } from "@/lib/schedule/action-id";

export async function changeFreeTime(old: IsoRange, next: IsoRange, visibleTo: VisibleTo): Promise<ActionResult> {
  const actionId = newActionId();
  let result = await addAvailability(next.start, next.end, visibleTo, actionId);
  if (!result.ok) return result;
  for (const part of outside(old, next)) {
    result = await removeAvailability(part.start, part.end, actionId);
    if (!result.ok) break;
  }
  return result;
}
