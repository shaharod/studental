/**
 * Changing one of my free-time blocks to new times (from the window or by dragging it):
 * add the new times, then remove the parts of the old block that the new times don't cover.
 */
import { outside, type IsoRange } from "@/lib/calendar/free-time";
import type { ActionResult } from "@/lib/calendar/types";
import { addAvailability, removeAvailability } from "@/server/calendar/actions";

export async function changeFreeTime(old: IsoRange, next: IsoRange): Promise<ActionResult> {
  let result = await addAvailability(next.start, next.end);
  if (!result.ok) return result;
  for (const part of outside(old, next)) {
    result = await removeAvailability(part.start, part.end);
    if (!result.ok) break;
  }
  return result;
}
