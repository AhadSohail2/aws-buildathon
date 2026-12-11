import { appUrl } from "@crackastore/auth";
import { Suspense } from "react";
import { requireSupplyChainContext } from "@/lib/auth";
import { logoutAction } from "./actions";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Supply Chain</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Suppliers, purchase orders and stock — sharing the same store, products and sign-in as the platform.
      </p>
      {/* Reads the session, so it streams in behind the boundary. */}
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading your store…</p>}>
        <Workspace />
      </Suspense>
    </main>
  );
}

async function Workspace() {
  const { user, tenant, role } = await requireSupplyChainContext("/");
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-zinc-200 p-6 dark:border-zinc-800">
      <p>
        Signed in as <strong>{user.email}</strong> · {role} of <strong>{tenant.name}</strong>
      </p>
      <div className="flex gap-3 text-sm">
        <a href={`${appUrl("platform")}/admin`} className="rounded-md border border-zinc-300 px-3 py-2 dark:border-zinc-700">
          Back to store admin
        </a>
        <form action={logoutAction}>
          <button type="submit" className="rounded-md border border-zinc-300 px-3 py-2 dark:border-zinc-700">
            Log out
          </button>
        </form>
      </div>
    </section>
  );
}
