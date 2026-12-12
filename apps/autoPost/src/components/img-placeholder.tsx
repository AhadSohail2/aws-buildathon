import { cn } from "@/lib/utils";

export function ImgPlaceholder({
  label,
  prompt,
  width,
  height,
  className,
  tone = "sage",
  src,
}: {
  label: string;
  prompt: string;
  width: number;
  height: number;
  className?: string;
  tone?: "sage" | "cream" | "warm";
  src?: string;
}) {
  const bg =
    tone === "sage"
      ? "bg-gradient-to-br from-sage-deep via-sage to-sage-deep"
      : tone === "warm"
      ? "bg-gradient-to-br from-[#a87a4a] via-[#c89568] to-[#7a5430]"
      : "bg-gradient-to-br from-cream-soft to-accent";
  const text = tone === "cream" ? "text-ink/60" : "text-cream/80";
  return (
    <div
      data-img-placeholder
      data-prompt={prompt}
      data-width={width}
      data-height={height}
      style={{ aspectRatio: `${width} / ${height}` }}
      className={cn(
        "relative w-full overflow-hidden rounded-3xl flex items-end p-5",
        src ? "" : bg,
        className,
      )}
    >
      {src ? (
        <img
          src={src}
          alt={label}
          width={width}
          height={height}
          loading="lazy"
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <>
          <div className="absolute inset-0 halo opacity-30" />
          <div className={cn("relative text-xs uppercase tracking-[0.25em]", text)}>
            {label}
          </div>
        </>
      )}
    </div>
  );
}