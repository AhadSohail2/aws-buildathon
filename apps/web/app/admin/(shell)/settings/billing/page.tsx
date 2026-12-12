import { ButtonLink, Card, CardDescription, CardTitle, Meter, Money, PageHeader, Pill, cx } from "@crackastore/ui";
import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { getAdminContext } from "@/lib/data/tenant";
import { PLANS, planFor } from "@/lib/plans";
import { subscriptionWhatsAppUrl } from "@/lib/subscription";

export const metadata: Metadata = { title: "Billing" };

/** Plan usage and options. Upgrades go to WhatsApp for now. */
export default async function BillingPage() {
  const { tenant, repo, stores } = await getAdminContext();
  const plan = planFor(tenant.plan.name);
  const products = (await repo.listProducts()).length;
  const orders = tenant.plan.ordersUsed;
  const subscribeHref = subscriptionWhatsAppUrl();

  const usage = [
    { label: "Orders this month", used: orders, limit: plan.ordersPerMonth, note: "Orders over the limit still go through; we’ll talk before charging." },
    { label: "Products", used: products, limit: plan.products, note: "New products are blocked at the limit." },
    { label: "Stores", used: stores.length, limit: plan.stores, note: "Across your account." },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Settings · Billing"
        title="Plan and usage"
        actions={
          <ButtonLink href={subscribeHref} target="_blank" rel="noreferrer" variant="whatsapp" icon={<MessageCircle aria-hidden />}>
            Get a subscription
          </ButtonLink>
        }
      />

      <Card className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>{plan.name}</CardTitle>
            <CardDescription>{plan.price ? <><Money amount={plan.price} variant="inherit" /> a month</> : "Free"}</CardDescription>
          </div>
          <Pill tone="green">Active</Pill>
        </div>
        <ul className="grid gap-5 md:grid-cols-3">
          {usage.map((u) => {
            const pct = u.limit ? u.used / u.limit : 0;
            return (
              <li key={u.label}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium">{u.label}</span>
                  <span className="font-mono text-xs text-mute">
                    {u.used.toLocaleString("en-US")} / {u.limit.toLocaleString("en-US")}
                  </span>
                </div>
                <Meter className="mt-2" size="md" value={u.used} max={u.limit} tone={pct >= 1 ? "red" : pct >= 0.9 ? "gold" : "green"} label={u.label} />
                <p className="mt-1.5 text-xs text-mute">{u.note}</p>
              </li>
            );
          })}
        </ul>
      </Card>

      <section aria-label="Plans" className="grid gap-5 md:grid-cols-3">
        {PLANS.map((p) => {
          const current = p.name === plan.name;
          return (
            <Card key={p.name} variant={current ? "warning" : "default"} className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <CardTitle>{p.name.replace(" plan", "")}</CardTitle>
                {current ? <Pill tone="gold">Your plan</Pill> : null}
              </div>
              <p className="font-display text-heading font-semibold">
                {p.price ? <Money amount={p.price} variant="inherit" /> : "Free"}
                <span className="text-sm font-normal text-mute">{p.price ? " / month" : ""}</span>
              </p>
              <ul className={cx("flex flex-col gap-1 text-sm")}>
                <li>{p.ordersPerMonth.toLocaleString("en-US")} orders a month</li>
                <li>{p.products.toLocaleString("en-US")} products</li>
                <li>
                  {p.stores} store{p.stores === 1 ? "" : "s"}
                </li>
                <li>Dispatch labels, Urdu storefront</li>
              </ul>
              {current ? (
                <p className="mt-auto text-sm text-mute">This is your current plan.</p>
              ) : (
                <ButtonLink
                  href={subscribeHref}
                  target="_blank"
                  rel="noreferrer"
                  variant="whatsapp"
                  className="mt-auto"
                  icon={<MessageCircle aria-hidden />}
                >
                  Get subscription
                </ButtonLink>
              )}
            </Card>
          );
        })}
      </section>
      <p className="text-sm text-mute">
        Tap Get subscription to WhatsApp us on 0341 3737725. We invoice monthly; card and JazzCash billing comes later.
      </p>
    </div>
  );
}
