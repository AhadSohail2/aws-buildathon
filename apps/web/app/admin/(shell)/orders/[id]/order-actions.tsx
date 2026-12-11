"use client";

import { Button, Menu, buttonClassName, type MenuEntry } from "@crackastore/ui";
import { ChevronDown, PackageCheck, Truck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { changeOrderStatus } from "@/lib/admin/order-actions";
import { NEXT_STAGES, STAGE_META, type OrderStage } from "@/lib/orders/status";

const BEFORE_COURIER: OrderStage[] = ["to_confirm", "confirmed", "no_reply", "packed", "cancelled"];

/**
 * The obvious next step as a button (confirm, then book), plus every other
 * allowed move in "Change status". Cancelling asks first.
 */
export function OrderActions({ number, stage, hasCourier }: { number: number; stage: OrderStage; hasCourier: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirming, setConfirming] = useState<OrderStage | null>(null);

  const move = (to: OrderStage) =>
    startTransition(async () => {
      const r = await changeOrderStatus(number, to);
      setMessage(r.ok ? { text: r.message ?? "Updated" } : { text: r.error, error: true });
      setConfirming(null);
      router.refresh();
    });

  const next = NEXT_STAGES[stage];
  const primary: OrderStage | null = next.includes("packed") ? "packed" : next.includes("booked") ? "booked" : null;
  const others = next.filter((s) => s !== primary);
  const courierSide = others.filter((s) => !BEFORE_COURIER.includes(s));

  const entries: MenuEntry[] = [
    ...others
      .filter((s) => BEFORE_COURIER.includes(s) && s !== "cancelled")
      .map((s): MenuEntry => ({ id: s, label: STAGE_META[s].action, onSelect: () => move(s) })),
    ...(courierSide.length
      ? [
          { kind: "heading", id: "h", label: hasCourier ? "Courier update (if sync is behind)" : "Courier update" } as MenuEntry,
          ...courierSide.map((s): MenuEntry => ({ id: s, label: STAGE_META[s].action, onSelect: () => (s === "returned" ? setConfirming(s) : move(s)) })),
        ]
      : []),
    ...(next.includes("cancelled")
      ? [{ kind: "separator", id: "sep" } as MenuEntry, { id: "cancelled", label: "Cancel order", danger: true, onSelect: () => setConfirming("cancelled") }]
      : []),
  ];

  return (
    <>
      {message ? (
        <span role="status" className={message.error ? "max-w-80 text-sm text-red" : "max-w-80 text-sm text-mute"}>
          {message.text}
        </span>
      ) : null}
      {entries.length ? (
        <Menu
          label="Change status"
          trigger={
            <>
              Change status
              <ChevronDown aria-hidden />
            </>
          }
          triggerClassName={buttonClassName({ variant: "secondary" })}
          entries={entries}
          align="end"
          disabled={pending}
          panelClassName="w-72"
        />
      ) : null}
      {primary ? (
        <Button
          variant="gold"
          icon={primary === "packed" ? <PackageCheck aria-hidden /> : <Truck aria-hidden />}
          disabled={pending}
          onClick={() => move(primary)}
        >
          {pending ? "Working…" : STAGE_META[primary].action}
        </Button>
      ) : null}

      <ConfirmDialog
        open={confirming !== null}
        title={confirming === "returned" ? `Mark #${number} returned?` : `Cancel order #${number}?`}
        confirmLabel={confirming === "returned" ? "Mark returned" : "Cancel order"}
        danger
        pending={pending}
        onConfirm={() => confirming && move(confirming)}
        onClose={() => setConfirming(null)}
      >
        {confirming === "returned"
          ? "Use this when the parcel is back with you. No COD is due on it. This can’t be undone."
          : stage === "booked"
            ? "The booking is cancelled with the courier and the stock goes back on the shelf. This can’t be undone."
            : "The stock goes back on the shelf. This can’t be undone."}
      </ConfirmDialog>
    </>
  );
}
