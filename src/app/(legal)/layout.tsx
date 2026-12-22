// Privacy Policy and Terms (L3): public pages, logged in or not, with a plain frame.
export default function LegalLayout({ children }: LayoutProps<"/">) {
  return <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-5 py-8">{children}</main>;
}
