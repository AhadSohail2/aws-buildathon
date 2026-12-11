"use client";

import { Button, Field } from "@crackastore/ui";
import { useActionState, useState } from "react";
import { savePayoutAccount, type PayoutState } from "@/lib/admin/payment-actions";

/** Payout bank account. The saved IBAN is never sent back to the browser in full. */
export function PayoutForm({
  values,
  canEdit,
}: {
  values: { bankName: string; accountTitle: string; ibanMasked: string | null };
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState<PayoutState, FormData>(savePayoutAccount, {});
  const [changingIban, setChangingIban] = useState(!values.ibanMasked);
  const e = state.errors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4">
      <fieldset disabled={!canEdit || pending} className="grid gap-4 md:grid-cols-2">
        <Field label="Bank" name="bankName" defaultValue={values.bankName} placeholder="e.g. Meezan Bank" error={e.bankName} required />
        <Field label="Account title" name="accountTitle" defaultValue={values.accountTitle} placeholder="As printed on your cheque book" error={e.accountTitle} required />
        {changingIban ? (
          <Field
            className="md:col-span-2"
            label="IBAN"
            name="iban"
            mono
            autoComplete="off"
            placeholder="PK36 SCBL 0000 0011 2345 6702"
            error={e.iban}
            hint="24 characters, starts with PK. Checked before saving."
            required
          />
        ) : (
          <div className="flex flex-col gap-1.5 md:col-span-2">
            <span className="text-sm font-medium">IBAN</span>
            <div className="flex items-center gap-3 rounded-input border border-line bg-field px-3.5 py-3 font-mono">
              <span className="flex-1">{values.ibanMasked}</span>
              {canEdit ? (
                <button type="button" className="text-sm font-semibold text-green hover:underline" onClick={() => setChangingIban(true)}>
                  Change
                </button>
              ) : null}
            </div>
            <input type="hidden" name="keepIban" value="1" />
          </div>
        )}
      </fieldset>
      {e.form ? <p className="text-sm text-red">{e.form}</p> : null}
      {canEdit ? (
        <div className="flex items-center justify-end gap-3">
          {state.saved ? (
            <span role="status" className="text-sm text-green">
              Saved
            </span>
          ) : null}
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save payout account"}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-mute">Only owners can change the payout account.</p>
      )}
    </form>
  );
}
