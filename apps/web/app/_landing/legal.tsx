import { Logo } from "@crackastore/ui";
import Link from "next/link";
import type { ReactNode } from "react";
import "./landing.css";

export function LegalPage({
  kicker,
  title,
  children,
}: {
  kicker: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="landing min-h-dvh">
      <header className="landing-header">
        <Link href="/" aria-label="CrackAStore home">
          <Logo onDark />
        </Link>
        <nav aria-label="Legal" className="landing-nav ms-auto flex items-center gap-5">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
      </header>
      <main className="legal">
        <p className="landing-kicker">{kicker}</p>
        <h1>{title}</h1>
        <p className="updated">Last updated 12 December 2026</p>
        {children}
      </main>
      <footer className="landing-foot border-t border-[oklch(0.95_0.01_220/8%)] px-6 py-8">
        <div className="landing-wrap flex flex-wrap items-center justify-between gap-4 text-sm text-[color:var(--mute)]">
          <Logo onDark />
          <nav aria-label="Footer" className="flex gap-4">
            <Link href="/" className="hover:text-white">Home</Link>
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <Link href="/terms" className="hover:text-white">Terms</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
