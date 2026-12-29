// Privacy Policy and Terms (L3): public pages, logged in or not, on the grey page.
export default function LegalLayout({ children }: LayoutProps<"/">) {
  return <main className="sd-page-grey mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-6">{children}</main>;
}
