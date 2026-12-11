// App icons as PNG pictures: /pwa/icon/192, /pwa/icon/512, /pwa/icon/maskable-512, /pwa/icon/apple.
import { ImageResponse } from "next/og";
import { appConfig } from "@/config/app.config";
import { AppIcon } from "@/lib/pwa/icon";
import { iconList } from "@/lib/pwa/paths";

const ICONS = iconList(appConfig.pwa.iconSizes, appConfig.pwa.appleIconSize);

// Made once at build time, one picture per icon.
export function generateStaticParams() {
  return ICONS.map((i) => ({ name: i.name }));
}
export const dynamicParams = false;

export async function GET(_req: Request, ctx: RouteContext<"/pwa/icon/[name]">) {
  const { name } = await ctx.params;
  const icon = ICONS.find((i) => i.name === name);
  if (!icon) return new Response("Not found", { status: 404 });
  const { iconBackground, iconForeground } = appConfig.pwa;
  return new ImageResponse(
    <AppIcon size={icon.size} maskable={icon.maskable} background={iconBackground} foreground={iconForeground} />,
    { width: icon.size, height: icon.size },
  );
}
