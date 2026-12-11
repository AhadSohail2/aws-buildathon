import { Logo } from "@crackastore/ui";
import Link from "next/link";

/** Shared frame for sign-in screens (not in Figma yet; built from the shared components). */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,34rem)]">
      <aside data-surface="dark" className="hidden flex-col justify-between bg-ink p-12 text-paper lg:flex">
        <Link href="/" aria-label="CrackAStore home" className="self-start">
          <Logo size="lg" />
        </Link>
        <div>
          <p className="font-mono text-xs tracking-label text-gold uppercase">The store builder for Pakistan</p>
          <p className="mt-3 max-w-md font-display text-heading text-paper italic">
            Open a store at noon. Ship the first parcel by evening.
          </p>
        </div>
      </aside>
      <main className="flex items-center justify-center px-5 py-12">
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
