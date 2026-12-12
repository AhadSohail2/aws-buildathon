import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandMark } from "./brand-mark";
import { ImgPlaceholder } from "./img-placeholder";
import type { ReactNode } from "react";
import authBg from "@/assets/auth-bg.jpg";

export function AuthShell({
  title, sub, children, footer,
}: { title: string; sub?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="min-h-screen p-4 bg-background grid lg:grid-cols-2 gap-4">
      <div className="hidden lg:block relative rounded-[2rem] overflow-hidden">
        <ImgPlaceholder
          label="Auth background — misty sage landscape"
          prompt="A cinematic landscape photo of soft misty sage-green hills at golden hour, painterly, calm, editorial, premium magazine quality"
          width={1200}
          height={1600}
          className="absolute inset-0 !rounded-none h-full"
          src={authBg.src}
        />
        <div className="absolute inset-0 bg-sage-deep/30" />
        <div className="relative h-full flex flex-col justify-between p-10 text-cream">
          <Link href="/"><BrandMark className="[&>div:first-child]:bg-cream/15 [&_div]:!text-cream" /></Link>
          <div>
            <div className="font-display text-5xl leading-tight max-w-md">
              "I haven't manually posted in 60 days. My audience hasn't noticed — in the best way."
            </div>
            <div className="mt-6 text-cream/70 text-sm">Brian H. · Solo founder · 84-day streak</div>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center p-4">
        <div className="w-full max-w-sm">
          <Link href="/" className="lg:hidden inline-block mb-8"><BrandMark /></Link>
          <h1 className="font-display text-5xl">{title}</h1>
          {sub && <p className="mt-3 text-ink/60">{sub}</p>}
          <div className="mt-10 glass rounded-2xl p-6">{children}</div>
          {footer && <div className="mt-6 text-sm text-ink/60 text-center">{footer}</div>}
        </div>
      </div>
    </div>
  );
}