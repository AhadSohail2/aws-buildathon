import Link from "next/link";
import { Suspense, type ReactNode } from "react";

type Search = Promise<{ next?: string | string[] }>;

const linkClass = "font-semibold text-green hover:underline";

/**
 * A link to `to` that carries the page's `?next=` along. Reading the URL makes
 * a page dynamic, so it renders inside Suspense with a plain link as fallback
 * and the rest of the page can still prerender.
 */
export function KeepNextLink({ to, searchParams, children }: { to: string; searchParams: Search; children: ReactNode }) {
  return (
    <Suspense fallback={<Link href={to} className={linkClass}>{children}</Link>}>
      <WithNext to={to} searchParams={searchParams}>
        {children}
      </WithNext>
    </Suspense>
  );
}

async function WithNext({ to, searchParams, children }: { to: string; searchParams: Search; children: ReactNode }) {
  const next = (await searchParams).next;
  const href = typeof next === "string" && next ? `${to}?next=${encodeURIComponent(next)}` : to;
  return (
    <Link href={href} className={linkClass}>
      {children}
    </Link>
  );
}
