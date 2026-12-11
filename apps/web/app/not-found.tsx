import { ButtonLink, Logo } from "@crackastore/ui";
import type { Metadata } from "next";
import { appUrl } from "@/lib/config";

export const metadata: Metadata = { title: "Page not found" };

/** Platform 404: the landing site, sign-in and the admin. */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-paper px-6 text-center text-ink">
      <Logo />
      <p className="font-mono text-sm text-mute">404</p>
      <h1 className="text-3xl font-semibold tracking-tight">This page doesn’t exist</h1>
      <p className="max-w-md text-mute">The link may be broken, or the page may have moved. Check the address, or head back.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <ButtonLink href="/">Go to home</ButtonLink>
        <ButtonLink href={appUrl("/admin")} variant="secondary">Open your admin</ButtonLink>
      </div>
    </main>
  );
}
