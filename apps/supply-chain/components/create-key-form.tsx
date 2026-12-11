"use client";

import { createApiKeyAction } from "@/app/supply-actions";
import { ActionForm, SubmitButton } from "./action-form";
import { CopyBox } from "./copy-box";
import { FormField } from "./fields";

/** Creates a key and shows it once (the render function stays on the client). */
export function CreateKeyForm() {
  return (
    <ActionForm action={createApiKeyAction} resetOnSuccess className="flex flex-wrap items-end gap-3">
      {(state) => (
        <>
          <FormField name="name" label="Key name" placeholder="Claude agent" required minLength={2} className="min-w-56 flex-1" />
          <SubmitButton>Create key</SubmitButton>
          {state?.secret ? (
            <div className="w-full">
              <CopyBox value={state.secret} label="Your new key (shown once)" />
            </div>
          ) : null}
        </>
      )}
    </ActionForm>
  );
}
