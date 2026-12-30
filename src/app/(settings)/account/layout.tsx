import { AccountList } from "@/components/settings/account-list";
import { AccountPanes } from "@/components/settings/account-panes";
import { requireUser } from "@/server/auth/session";

// Account Settings and its screens: on computers the list stays next to the open screen.
export default async function AccountLayout({ children }: LayoutProps<"/account">) {
  const user = await requireUser();
  return <AccountPanes list={<AccountList user={user} />}>{children}</AccountPanes>;
}
