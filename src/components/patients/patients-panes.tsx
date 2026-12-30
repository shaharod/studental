"use client";
/**
 * My Patients' layout (redesign 2): the list, and one patient's page. Phone: one at a time. Computers: the
 * list stays at the start and the chosen patient opens next to it.
 */
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { ListDetail } from "@/components/ui/list-detail";
import { APP_ROUTES } from "@/lib/app-routes";
import { useMyPatients } from "./my-patients";

export function PatientsPanes({ list, children }: { list: ReactNode; children: ReactNode }) {
  const path = usePathname();
  const atList = path === APP_ROUTES.patients;
  const { reload } = useMyPatients();
  // Back on the list: the codes and visits may have changed meanwhile (the layout never reloads by itself).
  const last = useRef(atList);
  useEffect(() => {
    if (atList && !last.current) reload();
    last.current = atList;
  }, [atList, reload]);
  return (
    <ListDetail open={!atList} id={path} list={list}>
      {children}
    </ListDetail>
  );
}
