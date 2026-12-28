// Shared frame for login, sign-up and login-code pages. The "(auth)" folder name is a
// group: it organizes files without appearing in the URL.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <h1 className="text-center text-3xl font-semibold">Studental</h1>
      {children}
    </main>
  );
}
