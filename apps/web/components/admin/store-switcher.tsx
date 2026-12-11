"use client";

import { StoreSwitcher, type StoreOption } from "@crackastore/ui";
import { useTransition } from "react";
import { switchStore } from "@/lib/admin/store-actions";

/** Sidebar store card: pick another store you belong to, or create one. */
export function AdminStoreSwitcher({ stores, activeId }: { stores: StoreOption[]; activeId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <StoreSwitcher
      stores={stores}
      activeId={activeId}
      pending={pending}
      createHref="/start"
      onSelect={(id) => startTransition(() => switchStore(id))}
    />
  );
}
