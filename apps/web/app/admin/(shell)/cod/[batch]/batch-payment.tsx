"use client";

import { Button } from "@crackastore/ui";
import { BadgeCheck, Banknote } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { markBatchPaid } from "@/lib/admin/cod-actions";
import type { SettlementBatch } from "@/lib/data/types";
import { PayoutDialog } from "../batches-table";

/** Record payment / mark paid buttons for one batch. */
export function BatchPayment({ batch }: { batch: SettlementBatch }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <>
      {message ? (
        <span role="status" className={message.error ? "text-sm text-red" : "text-sm text-mute"}>
          {message.text}
        </span>
      ) : null}
      <Button variant="secondary" icon={<Banknote aria-hidden />} onClick={() => setOpen(true)}>
        {batch.status === "paid" ? "Edit payment" : "Record payment"}
      </Button>
      {batch.status !== "paid" ? (
        <Button
          icon={<BadgeCheck aria-hidden />}
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await markBatchPaid(batch.batch);
              setMessage(r.ok ? { text: r.message } : { text: r.error, error: true });
              router.refresh();
            })
          }
        >
          Mark paid in full
        </Button>
      ) : null}
      <PayoutDialog
        key={open ? "open" : "closed"}
        batch={open ? batch : null}
        onClose={() => setOpen(false)}
        onDone={(text, error) => {
          setMessage({ text, error });
          setOpen(false);
          router.refresh();
        }}
      />
    </>
  );
}
