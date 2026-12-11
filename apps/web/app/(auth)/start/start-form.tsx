"use client";

import { Button, Field } from "@crackastore/ui";
import { useActionState, useState } from "react";
import { createStore, type CreateStoreState } from "@/lib/admin/store-actions";

const toSlug = (name: string) =>
  name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "").slice(0, 30);

export function StartForm({ rootDomain }: { rootDomain: string }) {
  const [state, action, pending] = useActionState<CreateStoreState, FormData>(createStore, {});
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);

  return (
    <form action={action} className="flex flex-col gap-4">
      {state.errors?.form ? <p role="alert" className="rounded-row bg-red-wash px-4 py-3 text-sm text-red">{state.errors.form}</p> : null}
      <Field
        label="Store name"
        name="name"
        required
        value={name}
        error={state.errors?.name}
        onChange={(e) => {
          setName(e.target.value);
          if (!slugEdited) setSlug(toSlug(e.target.value));
        }}
      />
      <Field
        label="Store address"
        name="slug"
        mono
        required
        value={slug}
        error={state.errors?.slug}
        suffix={<span className="font-mono text-sm">.{rootDomain}</span>}
        hint="Lowercase letters, numbers and dashes. You can add your own domain later."
        onChange={(e) => {
          setSlugEdited(true);
          setSlug(e.target.value.toLowerCase());
        }}
      />
      <Button type="submit" size="lg" fullWidth disabled={pending}>
        {pending ? "Creating your store…" : "Create store"}
      </Button>
    </form>
  );
}
