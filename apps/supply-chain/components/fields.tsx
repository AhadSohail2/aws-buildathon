"use client";

import { Field, SelectField, TextareaField, type FieldProps } from "@crackastore/ui";
import type { ComponentProps } from "react";
import { useFieldError } from "./action-form";

/** UI-kit fields that show the error the last submit returned for their name. */
export function FormField(props: FieldProps & { name: string }) {
  const error = useFieldError(props.name);
  return <Field error={error} {...props} />;
}

export function FormSelect(props: ComponentProps<typeof SelectField> & { name: string }) {
  const error = useFieldError(props.name);
  return <SelectField error={error} {...props} />;
}

export function FormTextarea(props: ComponentProps<typeof TextareaField> & { name: string }) {
  const error = useFieldError(props.name);
  return <TextareaField error={error} {...props} />;
}
