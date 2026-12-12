import { cx } from "@crackastore/ui";
import { MessageCircle } from "lucide-react";
import { whatsappHref } from "@/lib/storefront/catalog";
import type { StoreDesign } from "@/lib/storefront/design";
import { t, type Locale } from "@/lib/i18n/messages";

export function whatsappButtonMessage(brand: string, custom: string): string {
  const trimmed = custom.trim();
  return trimmed || `Hi ${brand}, I want to place an order.`;
}

/** Number the floating button will open: override first, then Settings → Store. */
export function resolveWhatsappNumber(design: StoreDesign, storeWhatsapp: string | null | undefined): string | null {
  const override = design.whatsappButton.number.trim();
  if (override) return override;
  const store = (storeWhatsapp ?? "").trim();
  return store || null;
}

/**
 * Floating WhatsApp chat control for the live storefront and the editor preview.
 * `fixed` pins to the viewport; `absolute` stays inside the preview frame.
 */
export function WhatsAppButton({
  design,
  storeWhatsapp,
  brand,
  locale = "en",
  position = "fixed",
  editing = false,
}: {
  design: StoreDesign;
  storeWhatsapp: string | null | undefined;
  brand: string;
  locale?: Locale;
  position?: "fixed" | "absolute";
  /** Preview only: show the button but do not navigate. */
  editing?: boolean;
}) {
  if (!design.whatsappButton.enabled) return null;
  const number = resolveWhatsappNumber(design, storeWhatsapp);
  const href = whatsappHref(number, whatsappButtonMessage(brand, design.whatsappButton.message));
  if (!href) {
    if (!editing) return null;
    return (
      <span
        role="status"
        className={cx(
          "pointer-events-none z-30 flex size-14 items-center justify-center rounded-full border border-dashed border-current/40 bg-card/90 text-mute shadow-mockup",
          position === "fixed"
            ? "fixed end-4 bottom-[max(1rem,env(safe-area-inset-bottom))]"
            : "absolute end-4 bottom-4",
        )}
        title="Add a WhatsApp number in Settings → Store, or type one here."
      >
        <MessageCircle aria-hidden className="size-6 stroke-[1.75]" />
        <span className="sr-only">Add a WhatsApp number to show this button</span>
      </span>
    );
  }

  const className = cx(
    "z-30 flex size-14 items-center justify-center rounded-full bg-whatsapp text-card shadow-mockup transition hover:brightness-95",
    position === "fixed" ? "fixed end-4 bottom-[max(1rem,env(safe-area-inset-bottom))]" : "absolute end-4 bottom-4",
  );
  const label = t(locale, "chatOnWhatsapp");

  if (editing) {
    return (
      <span role="img" aria-label={label} className={cx(className, "pointer-events-none")}>
        <MessageCircle aria-hidden className="size-6 stroke-[1.75]" />
      </span>
    );
  }

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className={className}>
      <MessageCircle aria-hidden className="size-6 stroke-[1.75]" />
    </a>
  );
}
