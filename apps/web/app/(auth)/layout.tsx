import { Logo } from "@crackastore/ui";
import Link from "next/link";
import { ThemeToggle } from "@/components/admin/theme-toggle";

/** Shared frame for sign-in screens — Lovable story panel + form. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,34rem)]">
      <aside data-surface="dark" className="relative hidden flex-col justify-between bg-inverse p-12 text-on-inverse lg:flex">
        <div className="flex items-start justify-between gap-4">
          <Link href="/" aria-label="CrackAStore home" className="self-start">
            <Logo size="lg" onDark />
          </Link>
        </div>
        <div>
          <p className="text-xs font-bold tracking-label text-gold uppercase">The store builder for Pakistan</p>
          <p className="mt-3 max-w-md font-display text-heading text-on-inverse italic">
            Open a store at noon. Ship the first parcel by evening.
          </p>
        </div>
      </aside>
      <main className="relative flex items-center justify-center bg-paper px-5 py-12">
        <div className="absolute top-5 end-5">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo onDark={false} />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
