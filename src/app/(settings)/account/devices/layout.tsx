import { DeviceKeyProvider } from "@/components/devices/device-key";
import { requireUser } from "@/server/auth/session";

// My Devices and its screens need this device's key state (the Account Settings frame doesn't have the app's providers).
export default async function DevicesLayout({ children }: LayoutProps<"/account/devices">) {
  const user = await requireUser();
  return <DeviceKeyProvider userId={user.id}>{children}</DeviceKeyProvider>;
}
