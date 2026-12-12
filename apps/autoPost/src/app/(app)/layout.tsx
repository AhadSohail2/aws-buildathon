import { Suspense, type ReactNode } from "react";
import { requireSocialContext } from "@/lib/auth";
import { AppShell } from "./app-shell";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center bg-paper text-mute">Loading…</div>}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}

async function AuthenticatedShell({ children }: { children: ReactNode }) {
  const ctx = await requireSocialContext();
  return (
    <AppShell user={ctx.user} storeName={ctx.tenant.name} storeHost={ctx.tenant.slug}>
      {children}
    </AppShell>
  );
}
