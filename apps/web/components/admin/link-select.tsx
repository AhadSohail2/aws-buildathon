"use client";

import { Select, type SelectItem } from "@crackastore/ui";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** Styled select whose options are URLs (filters built on the server). */
export function LinkSelect({
  label,
  value,
  options,
  className,
}: {
  label: string;
  value: string;
  options: Array<SelectItem & { href: string }>;
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Select
      label={label}
      hideLabel
      className={className}
      value={value}
      disabled={pending}
      options={options}
      onValueChange={(v) => {
        const href = options.find((o) => o.value === v)?.href;
        if (href) startTransition(() => router.replace(href, { scroll: false }));
      }}
    />
  );
}
