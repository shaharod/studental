"use client";
/** Links of Account Settings' list. They pass on the page Account Settings was opened from (`?from=`). */
import { usePathname, useSearchParams } from "next/navigation";
import type { ComponentProps } from "react";
import { BackButton } from "@/components/ui/button";
import { CardRow } from "@/components/ui/card";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, guideRoute, settingsBackPath, settingsFrom } from "@/lib/app-routes";

type Screen = Parameters<typeof accountScreenRoute>[0];

function useFrom() {
  return useSearchParams().get(SETTINGS_FROM) ?? undefined;
}

/** A row that opens one of Account Settings' own screens. On computers the open one is marked; `first` is the one shown at /account. */
export function AccountRow({ screen, first = false, ...row }: { screen: Screen; first?: boolean } & Omit<ComponentProps<typeof CardRow>, "href" | "current" | "onClick">) {
  const path = usePathname();
  const from = settingsFrom(useFrom());
  const open = path === screen || path.startsWith(`${screen}/`) || (first && path === APP_ROUTES.account);
  return <CardRow {...row} href={accountScreenRoute(screen, from)} current={open} />;
}

export function GuideRow(row: Omit<ComponentProps<typeof CardRow>, "href" | "current" | "onClick">) {
  return <CardRow {...row} href={guideRoute(settingsFrom(useFrom()))} />;
}

/** The round ‹ over the list: back to the page Account Settings was opened from. */
export function AccountBack({ label }: { label: string }) {
  return <BackButton href={settingsBackPath(useFrom())} label={label} />;
}
