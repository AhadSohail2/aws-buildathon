import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";
import { cn } from "@/lib/utils";

type Tone = "success" | "neutral" | "danger";

const toneStyles: Record<Tone, string> = {
  success: "bg-sage/15 text-sage-deep",
  neutral: "bg-cream-soft text-ink/70",
  danger: "bg-destructive/10 text-destructive",
};

/**
 * Public, auth-free result page shell for the email approval flow. Lives
 * outside the (app) route group so unauthenticated recipients can land here
 * straight from their inbox.
 */
export function ResultShell({
  icon,
  tone = "neutral",
  title,
  message,
  primary,
  secondary,
}: {
  icon: ReactNode;
  tone?: Tone;
  title: string;
  message: ReactNode;
  primary?: { href: string; label: string };
  secondary?: { href: string; label: string };
}) {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
      <Link href="/" className="mb-10">
        <BrandMark />
      </Link>
      <div className="w-full max-w-md glass rounded-3xl p-8 text-center">
        <div
          className={cn(
            "mx-auto h-16 w-16 rounded-2xl grid place-items-center",
            toneStyles[tone]
          )}
        >
          {icon}
        </div>
        <h1 className="mt-6 font-display text-3xl text-ink">{title}</h1>
        <p className="mt-3 text-sm text-ink/60 leading-relaxed">{message}</p>
        {(primary || secondary) && (
          <div className="mt-8 flex flex-col gap-3">
            {primary && (
              <Link
                href={primary.href}
                className="inline-flex items-center justify-center h-11 rounded-full bg-sage-deep text-cream text-sm font-medium hover:opacity-90 transition"
              >
                {primary.label}
              </Link>
            )}
            {secondary && (
              <Link
                href={secondary.href}
                className="inline-flex items-center justify-center h-11 rounded-full text-sm text-ink/70 hover:bg-cream-soft transition"
              >
                {secondary.label}
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
