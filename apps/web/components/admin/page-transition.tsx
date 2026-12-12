"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

type SweepVariant = "wipe" | "rise" | "bands" | "iris";
const SWEEPS: SweepVariant[] = ["wipe", "rise", "bands", "iris"];

const NAV = [
  { href: "/admin", label: "Today", exact: true },
  { href: "/admin/get-started", label: "Today" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/dispatch", label: "Dispatch" },
  { href: "/admin/customers", label: "Customers" },
  { href: "/admin/whatsapp", label: "WhatsApp" },
  { href: "/admin/storefront", label: "Storefront" },
  { href: "/admin/settings", label: "Settings" },
] as const;

/** Sidebar order, so moving down the nav sweeps forward and up sweeps back. */
const ORDER = [
  "/admin",
  "/admin/orders",
  "/admin/products",
  "/admin/dispatch",
  "/admin/customers",
  "/admin/whatsapp",
  "/admin/storefront",
  "/admin/settings",
];

function place(pathname: string) {
  if (pathname === "/admin/get-started") return { index: 0, label: "Today" };
  const hit = NAV.find((n) => (n.exact ? pathname === n.href : pathname === n.href || pathname.startsWith(n.href + "/")));
  const href = hit?.href === "/admin/get-started" ? "/admin" : (hit?.href ?? "/admin");
  const index = Math.max(0, ORDER.indexOf(href));
  return { index, label: hit?.label ?? "Your store" };
}

function PageSweep({ variant, dir, label }: { variant: Exclude<SweepVariant, "iris">; dir: number; label: string }) {
  if (variant === "bands") {
    return (
      <div className="page-sweep bands" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => {
          const order = dir > 0 ? i : 5 - i;
          return (
            <div
              key={i}
              className={`sweep-band${i % 3 === 0 ? " tint" : ""}`}
              style={{ transformOrigin: i % 2 ? "bottom" : "top", animationDelay: `${0.08 + order * 0.1}s` }}
            />
          );
        })}
        <span className="sweep-label floating">{label}</span>
      </div>
    );
  }
  const vertical = variant === "rise";
  return (
    <div className="page-sweep" data-variant={variant} data-dir={dir > 0 ? "1" : "-1"} aria-hidden="true">
      <div className="sweep-paper">
        <span className="sweep-label">{label}</span>
      </div>
      <div className={`sweep-edge${vertical ? (dir > 0 ? " v up" : " v down") : ""}`}>
        <i />
      </div>
    </div>
  );
}

/** Same page curtains as the Lovable shell: wipe, rise, bands, or iris. Never on the first paint. */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const stage = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 160, y: 120 });
  const lastVariant = useRef<SweepVariant | null>(null);
  const [sweep, setSweep] = useState<{ path: string; dir: number; variant: SweepVariant } | null>(null);
  const [prevPath, setPrevPath] = useState<string | null>(null);

  if (pathname !== prevPath) {
    const from = prevPath;
    const prevIndex = from === null ? place(pathname).index : place(from).index;
    const next = place(pathname);
    const pool = SWEEPS.filter((v) => v !== lastVariant.current);
    const variant = pool[Math.floor(Math.random() * pool.length)] ?? "wipe";
    lastVariant.current = variant;
    setPrevPath(pathname);
    setSweep(from === null ? null : { path: pathname, dir: next.index >= prevIndex ? 1 : -1, variant });
  }

  useEffect(() => {
    const down = (e: PointerEvent) => {
      const r = stage.current?.getBoundingClientRect();
      pointer.current = { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
    };
    window.addEventListener("pointerdown", down, { passive: true });
    return () => window.removeEventListener("pointerdown", down);
  }, []);

  const variant = sweep?.path === pathname ? sweep.variant : "wipe";
  const iris = variant === "iris" && sweep?.path === pathname;
  const { x, y } = pointer.current;

  return (
    <div ref={stage} className="page-stage">
      {sweep && sweep.path === pathname && sweep.variant !== "iris" ? (
        <PageSweep key={pathname} variant={sweep.variant} dir={sweep.dir} label={place(pathname).label} />
      ) : null}
      <div
        key={pathname}
        className={iris ? "page-enter iris" : "page-enter rise"}
        style={iris ? ({ "--ix": `${x}px`, "--iy": `${y}px` } as CSSProperties) : undefined}
      >
        {children}
      </div>
    </div>
  );
}
