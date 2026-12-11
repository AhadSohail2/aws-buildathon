import { formatPkr } from "@crackastore/shared";
import { PageHeader } from "@/components/page-header";

const METRICS = [
  {
    label: "Today's orders",
    value: "0",
    hint: "Orders created today across WhatsApp and website.",
  },
  {
    label: "Revenue",
    value: formatPkr(0),
    hint: "Collected and pending COD value for today.",
  },
  {
    label: "Low stock",
    value: "0",
    hint: "Variants at or below their low-stock threshold.",
  },
] as const;

export default function DashboardPage() {
  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Overview of today's commerce activity."
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {METRICS.map((metric) => (
          <article
            key={metric.label}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <p className="text-sm text-[var(--muted)]">{metric.label}</p>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-[var(--ink)]">
              {metric.value}
            </p>
            <p className="mt-2 text-sm text-[var(--muted)]">{metric.hint}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
