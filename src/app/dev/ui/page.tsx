// Design pass preview (development server only): every new building block on one page, to check the
// look before the screens use them. Open http://localhost:3000/dev/ui while `npm run dev` runs.
// A production build answers "not found" here (and asks for a login first: src/lib/auth/routes.ts).
import { notFound } from "next/navigation";
import { Preview } from "./preview";

export default function DevUiPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Preview />;
}
