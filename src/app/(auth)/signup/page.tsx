import Link from "next/link";
import { appConfig } from "@/config/app.config";
import { ROUTES } from "@/lib/auth/routes";
import { SignUpForm } from "./signup-form";

// A server component: it reads the config on the server and passes only the
// number the form needs to the browser.
export default function SignUpPage() {
  return (
    <>
      <SignUpForm passwordMinLength={appConfig.auth.passwordMinLength} />
      <p className="text-center text-sm">
        Already have an account?{" "}
        <Link href={ROUTES.login} className="underline">
          Log in
        </Link>
      </p>
    </>
  );
}
