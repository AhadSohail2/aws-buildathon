import {
  ButtonLink,
  COURIERS,
  Card,
  CardTitle,
  CourierBadge,
  Eyebrow,
  Meter,
  PageHeader,
  Pill,
  buttonClassName,
  cx,
  storeThemeStyle,
  type CourierId,
} from "@crackastore/ui";
import { Check, ChevronRight, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { StoreBlocks } from "@/components/storefront/sections";
import { DEFAULT_DESIGN } from "@/lib/storefront/design";
import { readBlocks } from "@/lib/storefront/validate";
import { adminRepository, storeUrl } from "@/lib/data/tenant";

export const metadata: Metadata = { title: "Get started" };

/** Platform support line. TODO: set the real WhatsApp number before launch. */
const SUPPORT_WHATSAPP_URL = "https://wa.me/?text=Help%20me%20connect%20my%20courier";

const ALL_COURIERS: CourierId[] = ["postex", "tcs", "leopards", "trax"];

type Step = {
  id: string;
  title: string;
  description: string;
  done: boolean;
  href: string;
  body?: ReactNode;
};

export default async function GetStartedPage() {
  const repo = await adminRepository();
  const [state, page, products] = await Promise.all([repo.getOnboarding(), repo.getStorePage("home"), repo.listProducts()]);
  const { tenant } = repo;

  const connected = new Set(state.connectedCouriers);
  const steps: Step[] = [
    {
      id: "product", title: "Add your first product", href: "/admin/products/new", done: state.products > 0,
      description: state.products > 0 ? `${state.products} products in your catalog` : "Add one by hand or import a CSV",
    },
    {
      id: "theme", title: "Choose a theme", href: "/admin/storefront/home", done: true,
      description: `${state.themeName} · edited ${state.themeEdits} times`,
    },
    {
      id: "couriers", title: "Connect your couriers", href: "/admin/settings/delivery",
      done: connected.size > 0,
      description:
        connected.size > 0
          ? `${[...connected].map((c) => COURIERS[c].name).join(", ")} connected`
          : "Paste your API keys once. We book parcels, fetch labels and track every delivery for you.",
    },
    {
      id: "domain", title: "Connect your domain", href: "/admin/settings/delivery", done: state.domainConnected,
      description: `Use your own domain instead of ${tenant.host}`,
    },
    {
      id: "test", title: "Place a test order", href: storeUrl(tenant), done: state.testOrderPlaced,
      description: "Walk the whole journey, from checkout to courier, in two minutes",
    },
  ];
  const current = steps.findIndex((s) => !s.done);
  const doneCount = steps.filter((s) => s.done).length;
  const minutesLeft = (steps.length - doneCount) * 4;

  const previewBlocks = (page?.blocks ?? []).filter((b) => ["announcement", "header", "hero", "featured"].includes(b.type));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={`Welcome · Step ${Math.min(current + 1 || steps.length, steps.length)} of ${steps.length}`}
        title={`Let’s get ${tenant.name} live.`}
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <Card className="flex flex-col">
          <ol className="flex flex-1 flex-col gap-2">
            {steps.map((step, i) => {
              const isCurrent = i === current;
              if (isCurrent) {
                return (
                  <li key={step.id} aria-current="step" className="rounded-row border border-gold bg-gold-wash p-5">
                    <div className="flex gap-4">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink font-mono text-sm text-gold">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h2 className="font-display text-title font-semibold tracking-display">{step.title}</h2>
                        <p className="mt-0.5 text-sm text-mute">{step.description}</p>
                        {step.id === "couriers" ? (
                          <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                            {ALL_COURIERS.map((c) => {
                              const on = connected.has(c);
                              return (
                                <li key={c} className={cx("rounded-row border bg-card p-3", on ? "border-green" : "border-line")}>
                                  <div className="flex items-center gap-2.5">
                                    <CourierBadge courier={c} size="md" />
                                    <span className="text-md font-medium">{COURIERS[c].name}</span>
                                  </div>
                                  {on ? (
                                    <span className="mt-3 flex h-8 items-center justify-center rounded-pill bg-green-soft text-sm font-medium text-green">
                                      Connected
                                    </span>
                                  ) : (
                                    <ButtonLink href="/admin/settings/delivery" size="sm" fullWidth className="mt-3">
                                      Connect
                                    </ButtonLink>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <ButtonLink href={step.href} size="sm" className="mt-4">
                            Start
                          </ButtonLink>
                        )}
                      </div>
                    </div>
                  </li>
                );
              }
              return (
                <li key={step.id} className="flex items-center gap-4 px-5 py-4">
                  {step.done ? (
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-green text-card">
                      <Check aria-hidden className="size-4 stroke-3" />
                    </span>
                  ) : (
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line font-mono text-sm text-mute">
                      {i + 1}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <h2 className={cx("font-display text-title font-semibold tracking-display", !step.done && "text-mute")}>
                      {step.title}
                    </h2>
                    <p className="text-sm text-mute">{step.description}</p>
                  </div>
                  {step.done ? (
                    <Pill tone="green">Done</Pill>
                  ) : (
                    <Link href={step.href} className="inline-flex items-center gap-1 text-sm font-semibold text-green hover:underline">
                      Start <ChevronRight aria-hidden className="size-4" />
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-row bg-paper px-5 py-4">
            <p className="text-sm">Stuck on a courier key? Our team sets it up with you on WhatsApp, free.</p>
            <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noreferrer" className={buttonClassName({ variant: "whatsapp", size: "sm" })}>
              <MessageCircle aria-hidden />
              Chat with us
            </a>
          </div>
        </Card>

        <div className="flex flex-col gap-5">
          <Card variant="dark">
            <Eyebrow tone="gold">Your progress</Eyebrow>
            <p className="mt-3 flex items-baseline gap-2">
              <span className="font-display text-jumbo font-semibold">{doneCount}</span>
              <span className="text-md text-paper/70">of {steps.length} steps</span>
            </p>
            <Meter className="mt-4" size="md" onDark tone="gold" value={doneCount} max={steps.length} label="Setup progress" />
            <p className="mt-3 text-sm text-paper/70">
              {minutesLeft > 0 ? `About ${minutesLeft} minutes left` : "All done — you’re live!"}
            </p>
          </Card>

          <Card>
            <CardTitle>Your store right now</CardTitle>
            <div
              aria-hidden
              inert
              style={storeThemeStyle(tenant.theme)}
              className="mt-4 overflow-hidden rounded-row border border-line"
            >
              <div style={{ width: 760, zoom: 0.44 }}>
                <StoreBlocks blocks={readBlocks(previewBlocks)} products={products} look={{ theme: tenant.theme, design: DEFAULT_DESIGN }} brand={tenant.brand} />
              </div>
            </div>
            <Link href={storeUrl(tenant)} target="_blank" className="mt-3 inline-block text-sm font-medium text-green hover:underline">
              Open your store
            </Link>
          </Card>

          <Card variant="highlight" padding="md">
            <Eyebrow tone="gold" className="normal-case">Tip</Eyebrow>
            <p className="mt-1 text-sm">Connect a courier before you launch, so your very first order books and tracks itself.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
