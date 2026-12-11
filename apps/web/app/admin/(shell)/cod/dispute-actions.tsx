"use client";

import { Button, ButtonLink, Pill } from "@crackastore/ui";
import { BadgeCheck, Check, Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { openDispute } from "@/lib/admin/actions";
import { resolveDispute } from "@/lib/admin/cod-actions";

/** Raise the dispute, download the proof, mark it settled. */
export function DisputeActions({ batch, alreadyOpen }: { batch: string; alreadyOpen: boolean }) {
  const router = useRouter();
  const [opened, setOpened] = useState(alreadyOpen);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="mt-4 flex flex-col gap-2.5">
      <div aria-live="polite">
        {opened ? (
          <Pill tone="green" size="md" icon={<Check aria-hidden />} className="w-full justify-center">
            Dispute raised
          </Pill>
        ) : (
          <Button
            size="lg"
            fullWidth
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                await openDispute(batch);
                setOpened(true);
              })
            }
          >
            Raise dispute
          </Button>
        )}
      </div>
      <ButtonLink href={`/admin/cod/export?batch=${encodeURIComponent(batch)}`} variant="secondary" size="lg" fullWidth icon={<Download aria-hidden />}>
        Download proof pack
      </ButtonLink>
      <Button
        variant="secondary"
        size="lg"
        fullWidth
        disabled={pending}
        icon={<BadgeCheck aria-hidden />}
        onClick={() =>
          startTransition(async () => {
            const r = await resolveDispute(batch);
            if (!r.ok) setError(r.error);
            router.refresh();
          })
        }
      >
        Shortfall paid
      </Button>
      {error ? <p className="text-sm text-red">{error}</p> : null}
    </div>
  );
}
