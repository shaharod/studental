"use client";
/**
 * Offline changes (O2): the courses data with the procedures logged on this device that wait to be
 * sent (they count already). The data itself reloads after they're sent (the outbox refreshes the page).
 */
import { useMemo } from "react";
import { useOutbox } from "@/components/offline/outbox";
import type { CoursesData } from "@/lib/courses/types";
import { withWaitingLogs } from "@/lib/courses/waiting";

export function useWaitingCourses(data: CoursesData): CoursesData {
  const { waiting } = useOutbox();
  return useMemo(() => withWaitingLogs(data, waiting), [data, waiting]);
}
