// The patient's booking page (/b/<code>): opened by strangers without a login, so it has its own
// plain frame, outside the logged-in app (no tabs, no account menu). Phone first.
export default function PublicBookingLayout({ children }: LayoutProps<"/b">) {
  return <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 py-8">{children}</main>;
}
