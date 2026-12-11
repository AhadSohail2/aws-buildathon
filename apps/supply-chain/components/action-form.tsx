"use client";

import { Button, cx, type ButtonVariant } from "@crackastore/ui";
import { createContext, useActionState, useContext, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/app/supply-actions";

type Action = (state: ActionState, formData: FormData) => Promise<ActionState>;

const FieldErrors = createContext<Record<string, string>>({});
/** Field-level error from the last submit, for <Field error={useFieldError("phone")} />. */
export const useFieldError = (name: string) => useContext(FieldErrors)[name];

/**
 * A form bound to a Server Action, showing its error / success message.
 * Children may be a function of the last result (e.g. to show a new API key).
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  confirm,
}: {
  action: Action;
  children: ReactNode | ((state: ActionState) => ReactNode);
  className?: string;
  resetOnSuccess?: boolean;
  /** Ask before submitting (destructive actions). */
  confirm?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  const [formKey, setFormKey] = useState(0);
  const [lastState, setLastState] = useState<ActionState>(null);
  if (state !== lastState) {
    setLastState(state);
    if (resetOnSuccess && state?.ok) setFormKey((k) => k + 1);
  }
  return (
    <FieldErrors.Provider value={state?.fieldErrors ?? {}}>
      <form
        key={formKey}
        action={formAction}
        className={className}
        onSubmit={(e) => {
          if (confirm && !window.confirm(confirm)) e.preventDefault();
        }}
      >
        {typeof children === "function" ? children(state) : children}
        <FormMessage state={state} />
      </form>
    </FieldErrors.Provider>
  );
}

export function FormMessage({ state }: { state: ActionState }) {
  if (!state?.error && !state?.message) return null;
  return (
    <p
      role={state.error ? "alert" : "status"}
      className={cx("mt-3 text-sm", state.error ? "text-red" : "text-green")}
    >
      {state.error ?? state.message}
    </p>
  );
}

export function SubmitButton({
  children,
  variant = "primary",
  size = "md",
  name,
  value,
  className,
}: {
  children: ReactNode;
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  name?: string;
  value?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} size={size} name={name} value={value} disabled={pending} aria-busy={pending} className={className}>
      {children}
    </Button>
  );
}
