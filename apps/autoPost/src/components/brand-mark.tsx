import { cn } from "@/lib/utils";

export function BrandMark({ className, label = true }: { className?: string; label?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div className="relative h-8 w-8 rounded-xl bg-ink grid place-items-center overflow-hidden">
        <div className="absolute inset-0 halo opacity-70" />
        <svg viewBox="0 0 24 24" className="relative h-4 w-4 text-gold" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M4 18c4-2 6-6 8-12 2 6 4 10 8 12" strokeLinecap="round" />
          <circle cx="12" cy="9" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      </div>
      {label && (
        <div className="leading-none">
          <div className="font-display text-[19px] text-ink">Karobar <span className="text-gold">Social</span></div>
        </div>
      )}
    </div>
  );
}
