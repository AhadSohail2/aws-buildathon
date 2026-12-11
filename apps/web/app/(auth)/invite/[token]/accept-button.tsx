"use client";

import { Button } from "@crackastore/ui";
import { useState, useTransition } from "react";
import { acceptInvite } from "@/lib/admin/team-actions";

export function AcceptInvite({ token, storeName }: { token: string; storeName: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <Button
        size="lg"
        fullWidth
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const r = await acceptInvite(token);
            if (r?.error) setError(r.error);
          })
        }
      >
        {pending ? "Joining…" : `Join ${storeName}`}
      </Button>
      {error ? (
        <p role="alert" className="rounded-row bg-red-wash px-4 py-3 text-sm text-red">
          {error}
        </p>
      ) : null}
    </div>
  );
}
