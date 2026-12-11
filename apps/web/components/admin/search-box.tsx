"use client";

import { Field, cx } from "@crackastore/ui";
import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Search field that reports what was typed after a short pause (or on Enter). */
export function SearchBox({
  label,
  placeholder,
  value,
  onSearch,
  className,
}: {
  label: string;
  placeholder: string;
  value: string;
  onSearch: (q: string | undefined) => void;
  className?: string;
}) {
  const [q, setQ] = useState(value);
  const typed = useRef(false);
  const latest = useRef(onSearch);
  useEffect(() => {
    latest.current = onSearch;
  });

  useEffect(() => {
    if (!typed.current) return;
    const t = setTimeout(() => latest.current(q.trim() || undefined), 350);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <form
      role="search"
      className={cx("min-w-60 flex-1", className)}
      onSubmit={(e) => {
        e.preventDefault();
        latest.current(q.trim() || undefined);
      }}
    >
      <Field
        label={label}
        hideLabel
        shape="pill"
        prefix={<Search />}
        placeholder={placeholder}
        value={q}
        onChange={(e) => {
          typed.current = true;
          setQ(e.target.value);
        }}
        suffix={
          q ? (
            <button
              type="button"
              aria-label="Clear search"
              className="rounded-full p-0.5 hover:text-ink"
              onClick={() => {
                typed.current = true;
                setQ("");
              }}
            >
              <X />
            </button>
          ) : undefined
        }
      />
    </form>
  );
}
