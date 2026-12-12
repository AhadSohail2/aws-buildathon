import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cx } from "../lib/cx";

export type RadioCardProps = Omit<ComponentPropsWithoutRef<"input">, "type" | "title"> & {
  title: ReactNode;
  description?: ReactNode;
  /** store: merchant colour on the storefront. ink: platform admin. */
  tone?: "store" | "ink";
};

/** A large selectable option (payment method). Native radio underneath. */
export function RadioCard({ title, description, tone = "ink", className, ...input }: RadioCardProps) {
  return (
    <label
      className={cx(
        "flex cursor-pointer items-center gap-3.5 rounded-row border bg-card p-4 transition",
        "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
        "border-line",
        tone === "store"
          ? "has-checked:border-[1.5px] has-checked:border-store-primary has-checked:bg-store-primary/8"
          : "has-checked:border-[1.5px] has-checked:border-ink has-checked:bg-gold-wash",
        className,
      )}
    >
      <input type="radio" className="peer sr-only" {...input} />
      <span
        aria-hidden
        className={cx(
          "relative flex size-5.5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line bg-card",
          tone === "store"
            ? "peer-checked:border-store-primary peer-checked:bg-store-primary"
            : "peer-checked:border-brand peer-checked:bg-brand",
          "after:size-2 after:rounded-full after:bg-card after:opacity-0 peer-checked:after:opacity-100",
        )}
      />
      <span className="min-w-0">
        <span className="block text-md font-semibold text-ink">{title}</span>
        {description ? <span className="mt-0.5 block text-xs text-mute">{description}</span> : null}
      </span>
    </label>
  );
}
