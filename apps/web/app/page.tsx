import {
  ButtonLink,
  COURIERS,
  Card,
  CardTitle,
  CourierBadge,
  CourierChip,
  Eyebrow,
  Logo,
  Money,
  Pill,
  PipelineBar,
  cx,
  storeThemeStyle,
  type CourierId,
  type StoreTheme,
} from "@crackastore/ui";
import {
  ArrowRight,
  Banknote,
  Check,
  ChevronDown,
  Languages,
  PackageCheck,
  Palette,
  ScanBarcode,
  ShieldCheck,
  Truck,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { appUrl } from "@/lib/config";
import { PLANS } from "@/lib/plans";
import { HeroPhone } from "./_landing/hero-phone";
import { Reveal } from "./_landing/reveal";

export const metadata: Metadata = {
  title: { absolute: "CrackAStore · The store builder for Pakistan" },
  description:
    "Open an online store, take cash-on-delivery orders, book PostEx, TCS, Leopards or Trax in one click and see exactly who owes you what.",
};

const COURIER_IDS: CourierId[] = ["postex", "tcs", "leopards", "trax"];

/** Example merchant palette for the illustrations (merchant data, not platform tokens). */
const DEMO_THEME: StoreTheme = { primary: "#9C3D2A", background: "#F7EFE2", accent: "#E2A93B", secondary: "#2D6A6A", onPrimary: "#FFFCF5" };

const MARQUEE = [
  "Cash on delivery",
  "PostEx · TCS · Leopards · Trax",
  "Urdu storefronts",
  "Bulk booking",
  "4×6 labels",
  "COD reconciliation",
  "Your own domain",
  "WhatsApp-ready",
];

const FAQ = [
  {
    q: "Do my customers need a card?",
    a: "No. Cash on delivery is the default. Customers pay the rider, the courier remits to you, and the COD ledger shows every rupee on the way.",
  },
  {
    q: "Which couriers can I use?",
    a: "PostEx, TCS, Leopards and Trax. Paste your API key once; we pick the courier by city, book parcels, print labels and track every delivery.",
  },
  {
    q: "Can my store be in Urdu?",
    a: "Yes. Switch your store to Urdu and it renders right to left with a Nastaliq font, while your admin stays in English.",
  },
  {
    q: "What if a courier pays me short?",
    a: "The ledger matches what was delivered against what was remitted, flags the batch, lists the parcels with scan proof and lets you open a dispute.",
  },
  {
    q: "Can I use my own domain?",
    a: "Yes. You start on yourname.crackastore.com; add a CNAME and your own domain goes live with a free SSL certificate.",
  },
];

function Section({ id, eyebrow, title, intro, children, className }: { id?: string; eyebrow: string; title: ReactNode; intro?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-title` : undefined} className={cx("scroll-mt-24 px-5 py-20 sm:px-8 lg:py-28", className)}>
      <div className="mx-auto max-w-6xl">
        <Reveal className="max-w-2xl">
          <Eyebrow>{eyebrow}</Eyebrow>
          <h2 id={id ? `${id}-title` : undefined} className="mt-3 font-display text-heading font-semibold tracking-display-lg sm:text-hero">
            {title}
          </h2>
          {intro ? <p className="mt-4 text-lg text-mute">{intro}</p> : null}
        </Reveal>
        {children}
      </div>
    </section>
  );
}

function Feature({ icon, title, body, children, delay = 0 }: { icon: ReactNode; title: string; body: string; children: ReactNode; delay?: number }) {
  return (
    <Reveal delay={delay} className="h-full">
      <Card className="flex h-full flex-col gap-4 transition-transform duration-300 motion-safe:hover:-translate-y-1">
        <span className="flex size-10 items-center justify-center rounded-input bg-gold-wash text-ink [&_svg]:size-5 [&_svg]:stroke-[1.75]">{icon}</span>
        <div>
          <CardTitle as="h3">{title}</CardTitle>
          <p className="mt-1.5 text-md text-mute">{body}</p>
        </div>
        <div className="mt-auto">{children}</div>
      </Card>
    </Reveal>
  );
}

export default function Home() {
  return (
    <div className="bg-paper text-ink">
      <a href="#main" className="sr-only z-50 rounded-pill bg-gold px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:start-4 focus:top-4">
        Skip to content
      </a>

      {/* ---------------------------------------------------------- header */}
      <header data-surface="dark" className="sticky top-[env(safe-area-inset-top,0px)] z-40 border-b border-paper/10 bg-ink/95 text-paper backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 sm:px-8">
          <Link href="/" aria-label="CrackAStore home">
            <Logo />
          </Link>
          <nav aria-label="Main" className="ms-auto hidden items-center gap-6 text-sm text-paper/80 md:flex">
            <a href="#features" className="hover:text-paper">Features</a>
            <a href="#how" className="hover:text-paper">How it works</a>
            <a href="#pricing" className="hover:text-paper">Pricing</a>
            <a href="#faq" className="hover:text-paper">FAQ</a>
          </nav>
          <div className="ms-auto flex items-center gap-2 md:ms-0">
            <ButtonLink href={appUrl("/login")} variant="secondary" onDark size="sm">
              Sign in
            </ButtonLink>
            <ButtonLink href={appUrl("/signup")} variant="gold" size="sm">
              Open your store
            </ButtonLink>
          </div>
        </div>
      </header>

      <main id="main">
        {/* ------------------------------------------------------------ hero */}
        <section data-surface="dark" className="relative overflow-hidden bg-ink px-5 pt-16 pb-24 text-paper sm:px-8 lg:pt-24 lg:pb-32">
          {/* Woven stripes motif, echoing the storefront art. */}
          <div aria-hidden className="pointer-events-none absolute inset-y-0 end-0 hidden w-1/2 opacity-[0.06] lg:block">
            <div className="flex h-full justify-end gap-6 pe-10">
              {Array.from({ length: 10 }, (_, i) => (
                <span key={i} className="w-3 bg-gold" />
              ))}
            </div>
          </div>

          <div className="relative mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1.1fr_0.9fr]">
            <div>
              <Reveal>
                <Pill tone="onDark" size="md">
                  Built for Pakistani sellers who ship COD
                </Pill>
              </Reveal>
              <Reveal delay={80}>
                <h1 className="mt-6 font-display text-hero font-semibold tracking-display-lg sm:text-jumbo">
                  Open a store at noon.
                  <span className="block text-gold">Ship the first parcel by evening.</span>
                </h1>
              </Reveal>
              <Reveal delay={160}>
                <p className="mt-6 max-w-xl text-lg text-paper/75">
                  CrackAStore is the store builder with cash on delivery and local couriers built in. Take orders, book PostEx, TCS,
                  Leopards or Trax in one click, and see exactly who owes you what.
                </p>
              </Reveal>
              <Reveal delay={240} className="mt-8 flex flex-wrap gap-3">
                <ButtonLink href={appUrl("/signup")} variant="gold" size="lg" iconEnd={<ArrowRight aria-hidden />}>
                  Open your store, free
                </ButtonLink>
                <ButtonLink href="#how" variant="secondary" onDark size="lg">
                  See how it works
                </ButtonLink>
              </Reveal>
              <Reveal delay={320} className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-paper/70">
                {["No card needed", "Free plan to start", "Urdu or English store"].map((t) => (
                  <span key={t} className="inline-flex items-center gap-1.5">
                    <Check aria-hidden className="size-4 text-gold" /> {t}
                  </span>
                ))}
              </Reveal>
            </div>

            <div className="relative mx-auto w-full max-w-md">
              <HeroPhone />
              {/* Floating proof cards */}
              <div aria-hidden className="absolute start-0 top-14 hidden w-56 motion-safe:animate-float sm:block lg:-start-16">
                <Card padding="sm" className="flex items-center gap-3 text-ink shadow-mockup">
                  <span className="flex size-9 items-center justify-center rounded-full bg-whatsapp text-card">
                    <Check className="size-4 stroke-3" />
                  </span>
                  <div>
                    <p className="font-display text-md font-semibold">Parcel verified</p>
                    <p className="text-xs text-mute">#1042 · handed to PostEx</p>
                  </div>
                </Card>
              </div>
              <div aria-hidden className="absolute end-0 bottom-20 hidden w-60 motion-safe:animate-float-slow sm:block lg:-end-10">
                <Card variant="dark" padding="sm" className="border border-paper/15 shadow-mockup">
                  <p className="text-xs text-gold">COD remitted this week</p>
                  <p className="mt-1 font-display text-title font-semibold">
                    <Money amount={27060000} variant="inherit" />
                  </p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-pill bg-paper/15">
                    <div className="h-full w-[62%] origin-left rounded-pill bg-gold motion-safe:animate-grow" />
                  </div>
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* --------------------------------------------------------- marquee */}
        <div aria-hidden className="overflow-hidden border-y border-line bg-gold py-3 text-ink">
          <div className="flex w-max motion-safe:animate-marquee">
            {[...MARQUEE, ...MARQUEE].map((t, i) => (
              <span key={i} className="flex items-center gap-6 px-6 font-mono text-sm tracking-label whitespace-nowrap uppercase">
                {t} <span className="size-1.5 rounded-full bg-ink" />
              </span>
            ))}
          </div>
        </div>

        {/* ------------------------------------------------------- couriers */}
        <section aria-label="Couriers" className="px-5 py-14 sm:px-8">
          <Reveal className="mx-auto flex max-w-6xl flex-col items-center gap-6 text-center">
            <p className="text-sm text-mute">Book and track with the couriers your customers already trust</p>
            <ul className="flex flex-wrap justify-center gap-x-10 gap-y-4">
              {COURIER_IDS.map((c) => (
                <li key={c}>
                  <CourierChip courier={c} size="lg" />
                </li>
              ))}
            </ul>
          </Reveal>
        </section>

        {/* ------------------------------------------------------- features */}
        <Section
          id="features"
          eyebrow="Everything after the order"
          title="The hard part of COD, handled."
          intro="Most store builders stop at checkout. CrackAStore keeps going: booking, handover, tracking and getting your cash back from the courier."
          className="pt-8 lg:pt-12"
        >
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            <Feature
              icon={<Banknote aria-hidden />}
              title="Know who owes you what"
              body="Every rupee from checkout to your bank, per parcel and per courier. Short remittances are flagged with scan proof."
            >
              <PipelineBar
                format="money"
                label="Where your COD money is"
                segments={[
                  { key: "r", label: "Remitted to you", value: 27060000, tone: "green" },
                  { key: "h", label: "Held by couriers", value: 6440000, tone: "blue" },
                  { key: "c", label: "With customers", value: 12890000, tone: "gold" },
                  { key: "s", label: "Short", value: 1840000, tone: "red" },
                ]}
              />
            </Feature>

            <Feature
              icon={<ScanBarcode aria-hidden />}
              title="Ship it right, once"
              body="Couriers are auto-picked by city and rate. Book a day’s parcels in one click, print 4×6 labels, and scan each one at handover."
              delay={100}
            >
              <div data-surface="dark" className="relative h-36 overflow-hidden rounded-row bg-ink">
                <span className="absolute start-4 top-4 size-6 border-s-2 border-t-2 border-gold" />
                <span className="absolute end-4 top-4 size-6 border-e-2 border-t-2 border-gold" />
                <span className="absolute start-4 bottom-4 size-6 border-s-2 border-b-2 border-gold" />
                <span className="absolute end-4 bottom-4 size-6 border-e-2 border-b-2 border-gold" />
                <div className="absolute inset-x-14 top-8 bottom-8 flex gap-[3px] bg-card px-3 py-3">
                  {Array.from({ length: 34 }, (_, i) => (
                    <span key={i} className="bg-ink" style={{ width: ((i * 7) % 4) + 1 }} />
                  ))}
                </div>
                <span className="absolute inset-x-6 h-0.5 bg-gold motion-safe:animate-scan" style={{ top: "50%" }} />
                <Pill tone="onDark" className="absolute end-3 bottom-3">
                  Verified · PostEx
                </Pill>
              </div>
            </Feature>

            <Feature
              icon={<Palette aria-hidden />}
              title="A store that looks like yours"
              body="Pick sections, edit words and colours with a live preview, and publish. Your store updates in seconds, on your own domain."
              delay={0}
            >
              <div className="overflow-hidden rounded-row border border-line">
                <div className="flex items-center gap-1.5 bg-sand/70 px-3 py-2">
                  <span className="size-2 rounded-full bg-red" />
                  <span className="size-2 rounded-full bg-gold" />
                  <span className="size-2 rounded-full bg-green" />
                  <span className="ms-2 rounded-pill bg-card px-2 py-0.5 font-mono text-2xs text-mute">yourstore.pk</span>
                </div>
                <div style={storeThemeStyle(DEMO_THEME)} className="flex items-center justify-between bg-store-primary px-5 py-6 text-store-on-primary">
                  <div>
                    <p className="font-mono text-2xs tracking-label uppercase opacity-80">Winter collection</p>
                    <p className="mt-1 font-display text-title font-semibold">Woven for long nights.</p>
                  </div>
                  <div className="flex h-16 items-end gap-1">
                    {[40, 70, 55, 90, 65].map((h, i) => (
                      <span key={i} className="w-2.5 rounded-t-badge bg-store-accent" style={{ height: `${h}%` }} />
                    ))}
                  </div>
                </div>
              </div>
            </Feature>

            <Feature
              icon={<Languages aria-hidden />}
              title="اردو میں اسٹور"
              body="Switch your store to Urdu and it reads right to left with a Nastaliq font. Checkout, tracking and messages are translated."
              delay={100}
            >
              <div lang="ur" dir="rtl" style={storeThemeStyle(DEMO_THEME)} className="rounded-row bg-paper p-4 text-md">
                <p className="font-semibold">کیش آن ڈیلیوری</p>
                <p className="text-sm text-mute">پارسل پہنچنے پر رائیڈر کو ادائیگی کریں</p>
                <span className="mt-3 inline-flex rounded-pill bg-store-primary px-4 py-1.5 text-sm text-store-on-primary">آرڈر دیں</span>
              </div>
            </Feature>
          </div>
        </Section>

        {/* ---------------------------------------------------- how it works */}
        <Section
          id="how"
          eyebrow="How it works"
          title="From sign-up to first parcel in an afternoon."
          className="bg-card"
        >
          <ol className="relative mt-14 grid gap-8 md:grid-cols-3">
            <span aria-hidden className="absolute start-6 end-6 top-6 hidden h-0.5 origin-left bg-line md:block" />
            {[
              { icon: <PackageCheck aria-hidden />, title: "Add your products", body: "Add them one by one with photos, or import a CSV from Shopify, WooCommerce or a spreadsheet." },
              { icon: <Truck aria-hidden />, title: "Connect a courier", body: "Paste your PostEx, TCS, Leopards or Trax API key once. It’s encrypted and never shown again." },
              { icon: <Banknote aria-hidden />, title: "Take COD orders", body: "Share your store link. Orders arrive in seconds; book, label, hand over and get paid." },
            ].map((s, i) => (
              <Reveal as="li" key={s.title} delay={i * 120} className="relative">
                <span className="relative z-10 flex size-12 items-center justify-center rounded-full bg-ink text-gold [&_svg]:size-5 [&_svg]:stroke-[1.75]">
                  {s.icon}
                </span>
                <p className="mt-5 font-mono text-xs tracking-label text-mute uppercase">Step {i + 1}</p>
                <h3 className="mt-1 font-display text-title font-semibold tracking-display">{s.title}</h3>
                <p className="mt-2 text-md text-mute">{s.body}</p>
              </Reveal>
            ))}
          </ol>
        </Section>

        {/* ------------------------------------------------------- security */}
        <section aria-label="Trust" className="px-5 py-16 sm:px-8">
          <Reveal className="mx-auto grid max-w-6xl gap-5 md:grid-cols-3">
            {[
              { title: "Your data is yours alone", body: "Every store’s data is isolated in the database itself, not just in the app." },
              { title: "Keys stay secret", body: "Courier API keys are encrypted; you’ll only ever see the last four characters." },
              { title: "No card data", body: "COD by default. When you add online payments, they run on your gateway’s hosted checkout." },
            ].map((t) => (
              <div key={t.title} className="flex gap-3">
                <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0 stroke-[1.75] text-green" />
                <div>
                  <p className="font-semibold">{t.title}</p>
                  <p className="text-sm text-mute">{t.body}</p>
                </div>
              </div>
            ))}
          </Reveal>
        </section>

        {/* -------------------------------------------------------- pricing */}
        <Section id="pricing" eyebrow="Pricing" title="Start free. Grow when your orders do." className="bg-card">
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {PLANS.map((p, i) => {
              const featured = p.name === "Growth plan";
              return (
                <Reveal key={p.name} delay={i * 100} className="h-full">
                  <Card variant={featured ? "dark" : "default"} className={cx("flex h-full flex-col gap-4", featured && "md:-translate-y-3")}>
                    <div className="flex items-center justify-between">
                      <CardTitle as="h3">{p.name.replace(" plan", "")}</CardTitle>
                      {featured ? <Pill tone="new">Most stores</Pill> : null}
                    </div>
                    <p className="font-display text-stat font-semibold tracking-display-lg">
                      {p.price ? <Money amount={p.price} variant="inherit" /> : "Free"}
                      {p.price ? <span className={cx("ms-1 text-md font-normal", featured ? "text-paper/60" : "text-mute")}>/ month</span> : null}
                    </p>
                    <ul className={cx("flex flex-col gap-2 text-md", featured ? "text-paper/85" : "text-ink")}>
                      {[
                        `${p.ordersPerMonth.toLocaleString("en-US")} orders a month`,
                        `${p.products.toLocaleString("en-US")} products`,
                        `${p.stores} store${p.stores === 1 ? "" : "s"}`,
                        "All four couriers",
                        "COD ledger and disputes",
                      ].map((f) => (
                        <li key={f} className="flex items-center gap-2">
                          <Check aria-hidden className={cx("size-4 shrink-0", featured ? "text-gold" : "text-green")} />
                          {f}
                        </li>
                      ))}
                    </ul>
                    <ButtonLink href={appUrl("/signup")} variant={featured ? "gold" : "secondary"} fullWidth className="mt-auto">
                      {p.price ? "Start free, upgrade later" : "Open your store"}
                    </ButtonLink>
                  </Card>
                </Reveal>
              );
            })}
          </div>
        </Section>

        {/* ------------------------------------------------------------ FAQ */}
        <Section id="faq" eyebrow="Questions" title="Good to know.">
          <div className="mt-10 flex max-w-3xl flex-col gap-3">
            {FAQ.map((f, i) => (
              <Reveal key={f.q} delay={i * 60}>
                <details className="group rounded-row border border-line bg-card px-5 py-4 open:shadow-card">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-md [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <ChevronDown aria-hidden className="size-4 shrink-0 text-mute transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="mt-3 text-md text-mute">{f.a}</p>
                </details>
              </Reveal>
            ))}
          </div>
        </Section>

        {/* ------------------------------------------------------------ CTA */}
        <section data-surface="dark" className="bg-ink px-5 py-20 text-paper sm:px-8">
          <Reveal className="mx-auto flex max-w-4xl flex-col items-center text-center">
            <div className="flex -space-x-2 rtl:space-x-reverse" aria-hidden>
              {COURIER_IDS.map((c) => (
                <CourierBadge key={c} courier={c} size="lg" onDark className="ring-2 ring-ink" />
              ))}
            </div>
            <h2 className="mt-6 font-display text-heading font-semibold tracking-display-lg sm:text-hero">
              Your first COD order could ship tonight.
            </h2>
            <p className="mt-4 max-w-xl text-lg text-paper/70">
              Set up takes minutes. Connect {COURIER_IDS.map((c) => COURIERS[c].name).join(", ")} when you’re ready.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <ButtonLink href={appUrl("/signup")} variant="gold" size="lg" iconEnd={<ArrowRight aria-hidden />}>
                Open your store, free
              </ButtonLink>
              <ButtonLink href={appUrl("/login")} variant="secondary" onDark size="lg">
                Sign in
              </ButtonLink>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-line px-5 py-10 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 text-sm text-mute">
          <Logo onDark={false} />
          <p>The store builder for Pakistan · Cash on delivery · Local couriers</p>
          <nav aria-label="Footer" className="flex gap-4">
            <a href="#pricing" className="hover:text-ink">Pricing</a>
            <a href="#faq" className="hover:text-ink">FAQ</a>
            <Link href={appUrl("/login")} className="hover:text-ink">Sign in</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
