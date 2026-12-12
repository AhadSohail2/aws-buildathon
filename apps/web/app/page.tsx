import {
  Logo,
  Money,
  PipelineBar,
  cx,
  storeThemeStyle,
  type StoreTheme,
} from "@crackastore/ui";
import { ArrowRight, Check, ChevronDown, Palette, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/admin/theme-toggle";
import { appUrl } from "@/lib/config";
import { PLANS } from "@/lib/plans";
import { notoNastaliq } from "./fonts-urdu";
import { ContactBox } from "./_landing/contact";
import { Ledger } from "./_landing/ledger";
import { Reveal } from "./_landing/reveal";
import "./_landing/landing.css";

export const metadata: Metadata = {
  title: { absolute: "CrackAStore · The store builder for Pakistan" },
  description:
    "Open an online store, take cash-on-delivery orders, pack and dispatch parcels, and see exactly who owes you what.",
};

const DEMO_THEME: StoreTheme = {
  primary: "#1F4D45",
  background: "#F4F1EA",
  accent: "#C4553A",
  secondary: "#2D6A6A",
  onPrimary: "#F7F4EE",
};

const FAQ = [
  {
    q: "Do my customers need a card?",
    a: "No. Cash on delivery is the default. Customers pay the rider when the parcel arrives.",
  },
  {
    q: "Can my store be in Urdu?",
    a: "Yes. Switch your store to Urdu and it renders right to left with a Nastaliq font, while your admin stays in English.",
  },
  {
    q: "Can I run the store from WhatsApp?",
    a: "Yes. The admin bot checks orders, packs, books parcels, and looks up customers, in Urdu, Roman Urdu, or English. Buyers also get an automatic WhatsApp confirmation when they order.",
  },
  {
    q: "Can I use my own domain?",
    a: "Yes. You start on yourname.crackastore.com; add a CNAME and your own domain goes live with a free SSL certificate.",
  },
];

const INDEX = ["Store builder", "WhatsApp bot", "Automated confirmation", "Cash on delivery", "Urdu storefronts", "Your own domain"];

function Feature({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <article className="feature">
      <h3>{title}</h3>
      <p>{body}</p>
      {children ? <div className="mt-5">{children}</div> : null}
    </article>
  );
}

export default function Home() {
  return (
    <div className={cx("landing min-h-dvh", notoNastaliq.variable)}>
      <a href="#main" className="sr-only z-50 rounded-pill bg-brand px-4 py-2 font-semibold text-brand-fg focus:not-sr-only focus:fixed focus:start-4 focus:top-4">
        Skip to content
      </a>

      <header className="landing-header">
        <Link href="/" aria-label="CrackAStore home">
          <Logo />
        </Link>
        <nav aria-label="Main" className="landing-nav ms-auto hidden items-center gap-6 lg:flex">
          <a href="#product">Product</a>
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <a href="#pricing">Pricing</a>
          <a href="#faq">FAQ</a>
          <a href="#contact">Contact</a>
        </nav>
        <div className="ms-auto flex items-center gap-2 lg:ms-0">
          <ThemeToggle />
          <Link href={appUrl("/login")} className="landing-btn ghost hidden sm:inline-flex">
            Sign in
          </Link>
          <Link href={appUrl("/signup")} className="landing-btn primary">
            Open your store
          </Link>
        </div>
      </header>

      <main id="main">
        <section className="landing-hero landing-wrap">
          <div>
            <p className="landing-kicker">
              For sellers who ship COD
              <span className="urdu" lang="ur" dir="rtl">واپس</span>
            </p>
            <h1>
              Open a store at noon.
              <em>Ship the first parcel by evening.</em>
            </h1>
            <p className="landing-lead">
              CrackAStore is the store builder with cash on delivery built in. Take orders, pack and dispatch,
              and see exactly who owes you what.
            </p>
            <div className="landing-actions">
              <Link href={appUrl("/signup")} className="landing-btn primary">
                Open your store, free <ArrowRight aria-hidden className="size-4" />
              </Link>
              <a href="#how" className="landing-btn ghost">
                See how it works
              </a>
            </div>
            <p className="landing-notes">
              <span>No card needed</span>
              <span>Free plan to start</span>
              <span>Urdu or English store</span>
            </p>
          </div>
          <Ledger />
        </section>

        <div className="landing-rule" aria-hidden>
          {INDEX.map((item) => (
            <span key={item}>{item}</span>
          ))}
        </div>

        <section id="product" className="landing-section">
          <div className="landing-wrap">
            <Reveal>
              <p className="landing-kicker">The product</p>
              <h2>Build the store. Run it from WhatsApp.</h2>
              <p className="intro">
                CrackAStore is the store builder, the admin bot, and the message that confirms the order. One shop, not three tools.
              </p>
            </Reveal>
            <ol className="steps">
              {[
                ["01", "Store builder", "Choose sections, rewrite the words, and set the colours with a live preview. Publish in Urdu or English, on yourname.crackastore.com or your own domain."],
                ["02", "WhatsApp bot", "Message the admin bot for today’s orders, packing, parcel booking, and a customer lookup. It answers in Urdu, Roman Urdu, or English."],
                ["03", "Automated confirmation", "A new order sends the buyer a WhatsApp confirmation on its own. Their reply lands back on the order, so you are not chasing screenshots."],
              ].map(([n, title, body], i) => (
                <Reveal as="li" key={n} delay={i * 90}>
                  <span>{n}</span>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        <section id="features" className="landing-section border-t border-line">
          <div className="landing-wrap">
            <Reveal>
              <p className="landing-kicker">Everything after the order</p>
              <h2>The hard part of COD, handled.</h2>
              <p className="intro">
                Most store builders stop at checkout. CrackAStore keeps going: packing, handover, tracking and getting your cash back.
              </p>
            </Reveal>
            <div className="feature-grid">
              <Reveal>
                <Feature
                  title="Know who owes you what"
                  body="Every rupee from checkout to your bank, per parcel. Short remittances are flagged with scan proof."
                >
                  <PipelineBar
                    format="money"
                    label="Where your COD money is"
                    segments={[
                      { key: "r", label: "Remitted to you", value: 27060000, tone: "green" },
                      { key: "h", label: "Cash held", value: 6440000, tone: "blue" },
                      { key: "c", label: "With customers", value: 12890000, tone: "gold" },
                      { key: "s", label: "Short", value: 1840000, tone: "red" },
                    ]}
                  />
                </Feature>
              </Reveal>
              <Reveal delay={80}>
                <Feature
                  title="Ship it right, once"
                  body="Book a day’s parcels in one click, print 4×6 labels, and scan each one at handover."
                >
                  <div className="relative h-36 overflow-hidden bg-[oklch(0.14_0.02_222)]">
                    <span className="absolute start-4 top-4 size-6 border-s border-t border-[oklch(0.7_0.13_28)]" />
                    <span className="absolute end-4 top-4 size-6 border-e border-t border-[oklch(0.7_0.13_28)]" />
                    <span className="absolute start-4 bottom-4 size-6 border-s border-b border-[oklch(0.7_0.13_28)]" />
                    <span className="absolute end-4 bottom-4 size-6 border-e border-b border-[oklch(0.7_0.13_28)]" />
                    <div className="absolute inset-x-12 top-7 bottom-7 flex gap-[3px] bg-[oklch(0.96_0.012_85)] px-3 py-3">
                      {Array.from({ length: 34 }, (_, i) => (
                        <span key={i} className="bg-[oklch(0.22_0.03_230)]" style={{ width: ((i * 7) % 4) + 1 }} />
                      ))}
                    </div>
                    <span className="absolute inset-x-6 h-px bg-[oklch(0.7_0.13_28)] motion-safe:animate-scan" />
                  </div>
                </Feature>
              </Reveal>
              <Reveal>
                <Feature
                  title="A store that looks like yours"
                  body="Pick sections, edit words and colours with a live preview, and publish. Your store updates in seconds, on your own domain."
                >
                  <div className="overflow-hidden border border-[oklch(0.24_0.03_230/14%)]">
                    <div className="flex items-center gap-2 bg-[oklch(0.93_0.01_85)] px-3 py-2 text-[oklch(0.4_0.02_230)]">
                      <span className="font-mono text-2xs">yourstore.pk</span>
                    </div>
                    <div style={storeThemeStyle(DEMO_THEME)} className="flex items-end justify-between bg-store-primary px-5 py-6 text-store-on-primary">
                      <div>
                        <p className="font-mono text-2xs tracking-label uppercase opacity-80">Winter collection</p>
                        <p className="mt-1 font-display text-title font-medium">Woven for long nights.</p>
                      </div>
                      <Palette aria-hidden className="size-5 opacity-70" />
                    </div>
                  </div>
                </Feature>
              </Reveal>
              <Reveal delay={80}>
                <Feature
                  title="اردو میں اسٹور"
                  body="Switch your store to Urdu and it reads right to left with a Nastaliq font. Checkout, tracking and messages are translated."
                >
                  <div lang="ur" dir="rtl" className="bg-[oklch(0.96_0.012_85)] p-4 text-[oklch(0.24_0.03_230)]">
                    <p className="font-semibold">کیش آن ڈیلیوری</p>
                    <p className="mt-1 text-sm opacity-70">پارسل پہنچنے پر رائیڈر کو ادائیگی کریں</p>
                    <span className="mt-3 inline-flex bg-[oklch(0.28_0.04_190)] px-4 py-1.5 text-sm text-[oklch(0.96_0.01_85)]">آرڈر دیں</span>
                  </div>
                </Feature>
              </Reveal>
            </div>
          </div>
        </section>

        <section id="how" className="landing-section border-t border-line">
          <div className="landing-wrap">
            <Reveal>
              <p className="landing-kicker">How it works</p>
              <h2>From sign-up to first parcel in an afternoon.</h2>
            </Reveal>
            <ol className="steps">
              {[
                ["01", "Add your products", "Add them one by one with photos, or import a CSV from Shopify, WooCommerce or a spreadsheet."],
                ["02", "Pack and dispatch", "Confirm orders, print 4×6 labels, and hand parcels over with a scan."],
                ["03", "Take COD orders", "Share your store link. Orders arrive in seconds; book, label, hand over and get paid."],
              ].map(([n, title, body], i) => (
                <Reveal as="li" key={n} delay={i * 90}>
                  <span>{n}</span>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        <section aria-label="Trust" className="landing-section pt-0">
          <ul className="landing-wrap grid gap-6 md:grid-cols-3">
            {[
              ["Your data is yours alone", "Every store’s data is isolated in the database itself, not just in the app."],
              ["Keys stay secret", "Secrets are encrypted; you’ll only ever see the last four characters when they exist."],
              ["No card data", "COD by default. When you add online payments, they run on your gateway’s hosted checkout."],
            ].map(([title, body]) => (
              <li key={title} className="flex gap-3">
                <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="mt-1 text-sm text-[color:var(--mute)]">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section id="pricing" className="landing-section border-t border-line">
          <div className="landing-wrap">
            <Reveal>
              <p className="landing-kicker">Pricing</p>
              <h2>Start free. Grow when your orders do.</h2>
            </Reveal>
            <div className="price-grid">
              {PLANS.map((p, i) => {
                const featured = p.name === "Growth plan";
                return (
                  <Reveal key={p.name} delay={i * 80}>
                    <article className={cx("price", featured && "featured")}>
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="font-medium">{p.name.replace(" plan", "")}</h3>
                        {featured ? <span className="text-xs tracking-[0.12em] text-brand uppercase">Most stores</span> : null}
                      </div>
                      <p className="amount">
                        {p.price ? <Money amount={p.price} variant="inherit" /> : "Free"}
                        <span className="per">{p.price ? "per month" : "to open your store"}</span>
                      </p>
                      <p className="includes">Store builder · WhatsApp bot · Automated confirmation</p>
                      <ul>
                        {[
                          `${p.ordersPerMonth.toLocaleString("en-US")} orders a month`,
                          `${p.products.toLocaleString("en-US")} products`,
                          `${p.stores} store${p.stores === 1 ? "" : "s"}`,
                          "COD dispatch and labels",
                          "WhatsApp bot and order confirmation",
                        ].map((f) => (
                          <li key={f} className="flex items-center gap-2">
                            <Check aria-hidden className="size-3.5 shrink-0" />
                            {f}
                          </li>
                        ))}
                      </ul>
                      <Link href={appUrl("/signup")} className={cx("landing-btn mt-auto", featured ? "primary" : "ghost")}>
                        {p.price ? "Start free, upgrade later" : "Open your store"}
                      </Link>
                    </article>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>

        <section id="faq" className="landing-section border-t border-line">
          <div className="landing-wrap split">
            <div className="faq">
              <Reveal>
                <p className="landing-kicker">Questions</p>
                <h2>Good to know.</h2>
              </Reveal>
              <div className="mt-6">
                {FAQ.map((f) => (
                  <details key={f.q}>
                    <summary>
                      {f.q}
                      <ChevronDown aria-hidden className="size-4" />
                    </summary>
                    <p>{f.a}</p>
                  </details>
                ))}
              </div>
            </div>
            <div id="contact">
              <ContactBox />
            </div>
          </div>
        </section>

        <section className="closing">
          <h2>Your first COD order could ship tonight.</h2>
          <p>Set up takes minutes. Add products, share your store, and start taking cash-on-delivery orders.</p>
          <div className="landing-actions justify-center">
            <Link href={appUrl("/signup")} className="landing-btn primary">
              Open your store, free <ArrowRight aria-hidden className="size-4" />
            </Link>
            <Link href={appUrl("/login")} className="landing-btn ghost">
              Sign in
            </Link>
          </div>
        </section>
      </main>

      <footer className="landing-foot border-t border-line px-6 py-8">
        <div className="landing-wrap flex flex-wrap items-center justify-between gap-4 text-sm text-[color:var(--mute)]">
          <Logo />
          <p>The store builder for Pakistan · Cash on delivery</p>
          <nav aria-label="Footer" className="flex gap-4">
            <a href="#pricing" className="hover:text-ink">Pricing</a>
            <a href="#faq" className="hover:text-ink">FAQ</a>
            <a href="#contact" className="hover:text-ink">Contact</a>
            <Link href="/privacy" className="hover:text-ink">Privacy</Link>
            <Link href="/terms" className="hover:text-ink">Terms</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
