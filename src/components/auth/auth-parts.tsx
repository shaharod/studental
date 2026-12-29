"use client";
/**
 * Building blocks for the logged-out pages (login, sign-up, code, forgot / new password; design pass,
 * 2026-12-29): a white card with an optional title and explanation, its full-width main button, and
 * the small centered line with a link under a card ("No account yet? Sign up").
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FitLine } from "@/components/ui/fit-line";

export function AuthCard({ title, text, children }: { title?: string; text?: ReactNode; children?: ReactNode }) {
  return (
    <Card className="flex flex-col gap-4 p-5">
      {title && (
        <div className="flex flex-col gap-1.5">
          <FitLine as="h2" className="text-section text-ink">{title}</FitLine>
          {text && <div className="text-subhead text-ink-2">{text}</div>}
        </div>
      )}
      {children}
    </Card>
  );
}

/** The form's main button; disables itself while the server is working. */
export function AuthSubmit({ children }: { children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="filled" className="w-full" disabled={pending}>
      {pending ? "…" : children}
    </Button>
  );
}

/** A centered line under a card: an optional question, then a blue link. */
export function AuthLink({ before, href, children }: { before?: string; href: string; children: ReactNode }) {
  return (
    <p className="text-center text-subhead text-ink-2">
      {before && <>{before} </>}
      <Link href={href} className="inline-block py-1 text-accent">{children}</Link>
    </p>
  );
}

/** A short message above the form ("You were logged out…"). */
export function AuthNotice({ children }: { children: ReactNode }) {
  return <p className="rounded-card bg-surface px-4 py-3 text-subhead text-ink">{children}</p>;
}
