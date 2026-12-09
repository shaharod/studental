import Link from "next/link";
import { ROUTES } from "@/lib/auth/routes";
import { LoginForm } from "./login-form";

const NOTICES: Record<string, string> = {
  idle: "You were logged out after a period of inactivity.",
  everywhere: "You were logged out on all devices.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { reason } = await searchParams;
  const notice = typeof reason === "string" ? NOTICES[reason] : undefined;
  return (
    <>
      {notice && <p className="rounded-lg bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-900">{notice}</p>}
      <LoginForm />
      <p className="text-center text-sm">
        No account yet?{" "}
        <Link href={ROUTES.signup} className="underline">
          Sign up
        </Link>
      </p>
    </>
  );
}
