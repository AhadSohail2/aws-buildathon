import {
  Avatar,
  Button,
  Card,
  CardDescription,
  CardTitle,
  Checkbox,
  CourierChip,
  DataCell,
  DataHeader,
  DataRow,
  DataRowGroup,
  DataTable,
  Eyebrow,
  Field,
  Logo,
  Meter,
  Money,
  PageHeader,
  PhoneFrame,
  Pill,
  PipelineBar,
  Segmented,
  SelectField,
  Sidebar,
  StatCard,
  STATUS_META,
  StatusPill,
  TextareaField,
  Timeline,
  Toggle,
  col,
  columns,
  type CourierId,
  type NavItem,
  type Status,
  type StoreTheme,
} from "@crackastore/ui";
import { Check, Download, Lock, MessageCircle, Plus, Printer, Search, Upload } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ChipDemo } from "./chip-demo";

export const metadata: Metadata = { title: "Component preview" };

/* Preview-only sample data. Not seed content. */
const demoTheme: StoreTheme = {
  primary: "#9C3D2A",
  background: "#F7EFE2",
  accent: "#E2A93B",
  secondary: "#2D6A6A",
  onPrimary: "#FFFCF5",
};

const nav: NavItem[] = [
  { href: "/admin", label: "Today", icon: "today", exact: true },
  { href: "/admin/orders", label: "Orders", icon: "orders", badge: 64 },
  { href: "/admin/products", label: "Products", icon: "products" },
  { href: "/admin/dispatch", label: "Dispatch", icon: "dispatch", badge: "new" },
  { href: "/admin/cod", label: "COD ledger", icon: "cod" },
  { href: "/admin/customers", label: "Customers", icon: "customers" },
  { href: "/admin/storefront", label: "Storefront", icon: "storefront" },
  { href: "/admin/settings", label: "Settings", icon: "settings" },
];

const swatches = [
  ["ink", "bg-ink", "#14201B"],
  ["ink-2", "bg-ink-2", "#1E2F28"],
  ["paper", "bg-paper", "#F5F0E6"],
  ["card", "bg-card", "#FFFCF5"],
  ["line", "bg-line", "#E4DCCB"],
  ["mute", "bg-mute", "#6F7A72"],
  ["gold", "bg-gold", "#F4A62A"],
  ["gold-soft", "bg-gold-soft", "#FBE7BE"],
  ["gold-wash", "bg-gold-wash", "#FDF3DC"],
  ["green", "bg-green", "#1E6B4E"],
  ["green-soft", "bg-green-soft", "#D9EBDD"],
  ["blue", "bg-blue", "#2F5D8A"],
  ["blue-soft", "bg-blue-soft", "#DCE6F0"],
  ["red", "bg-red", "#C9482B"],
  ["red-soft", "bg-red-soft", "#F6D9CE"],
  ["red-wash", "bg-red-wash", "#FBEAE3"],
  ["sand", "bg-sand", "#E9E1CF"],
  ["whatsapp", "bg-whatsapp", "#16824A"],
] as const;

const dispatchCols = columns(col.fixed(28), col.fixed(64), col.fill(), col.fixed(120), col.fixed(72), col.fixed(96));

const dispatchRows: Array<{
  id: string;
  name: string;
  city: string;
  courier: CourierId | null;
  kg: string;
  cod: number;
  state: "default" | "selected" | "error";
}> = [
  { id: "#1017", name: "Sana Rehman", city: "Peshawar", courier: "tcs", kg: "0.8", cod: 810000, state: "selected" },
  { id: "#1022", name: "Zainab Iqbal", city: "Lahore", courier: "postex", kg: "0.5", cod: 420000, state: "selected" },
  { id: "#1026", name: "Rabia Khan", city: "“Lahor” → did you mean Lahore?", courier: null, kg: "0.4", cod: 290000, state: "error" },
  { id: "#1027", name: "Faizan Butt", city: "Sialkot", courier: "leopards", kg: "1.5", cod: 1120000, state: "default" },
  { id: "#1028", name: "Noor Fatima", city: "Quetta", courier: "trax", kg: "0.7", cod: 640000, state: "default" },
];

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
        <h2 id={`${id}-title`} className="font-display text-heading font-semibold tracking-display">
          {title}
        </h2>
        {note ? <p className="text-sm text-mute">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
      <p className="w-36 shrink-0 font-mono text-xs text-mute">{label}</p>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

const sections = [
  ["brand", "Brand"],
  ["buttons", "Button"],
  ["pills", "Pills"],
  ["couriers", "CourierChip"],
  ["cards", "Card"],
  ["stats", "StatCard"],
  ["fields", "Field"],
  ["controls", "Controls"],
  ["table", "DataRow"],
  ["pipeline", "PipelineBar"],
  ["timeline", "Timeline"],
  ["money", "Money & Meter"],
  ["sidebar", "Sidebar"],
  ["phone", "PhoneFrame"],
] as const;

export default function UiPreviewPage() {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-14 px-6 py-10 lg:px-10">
      <PageHeader
        eyebrow="Phase 1 · packages/ui"
        title="Component preview"
        actions={<Pill tone="green">All variants</Pill>}
      />

      <nav aria-label="Sections" className="-mt-8 flex flex-wrap gap-2">
        {sections.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-pill border border-line bg-card px-3 py-1 text-sm hover:bg-sand">
            {label}
          </a>
        ))}
      </nav>

      {/* ---------------------------------------------------------------- Brand */}
      <Section id="brand" title="Brand foundations" note="Figma 00 · node 9:148">
        <Card variant="dark" padding="lg" className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <Logo size="lg" />
            <Eyebrow tone="onDark" className="mt-8">Color</Eyebrow>
            <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-6">
              {swatches.map(([name, cls, hex]) => (
                <li key={name}>
                  <span className={`block aspect-square rounded-input border border-paper/15 ${cls}`} />
                  <span className="mt-1.5 block text-xs font-medium text-paper">{name}</span>
                  <span className="block font-mono text-2xs text-paper/60">{hex}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <Eyebrow tone="gold">The store builder for Pakistan</Eyebrow>
            <p className="mt-2 font-display text-title text-paper italic">
              Open a store at noon. Ship the first parcel by evening.
            </p>
            <Eyebrow tone="onDark" className="mt-8">Type</Eyebrow>
            <dl className="mt-3 flex flex-col gap-5">
              <div className="flex items-center gap-4">
                <dt className="w-20 font-display text-hero font-semibold tracking-display-lg">Aa</dt>
                <dd>
                  <span className="block text-base font-semibold">Fraunces</span>
                  <span className="text-xs text-paper/60">Display & numbers</span>
                </dd>
              </div>
              <div className="flex items-center gap-4">
                <dt className="w-20 font-sans text-heading">Aa</dt>
                <dd>
                  <span className="block text-base font-semibold">DM Sans</span>
                  <span className="text-xs text-paper/60">Interface</span>
                </dd>
              </div>
              <div className="flex items-center gap-4">
                <dt className="w-20 font-mono text-heading text-gold">#4821</dt>
                <dd>
                  <span className="block text-base font-semibold">JetBrains Mono</span>
                  <span className="text-xs text-paper/60">Order IDs, tracking, COD amounts</span>
                </dd>
              </div>
            </dl>
          </div>
        </Card>
      </Section>

      {/* -------------------------------------------------------------- Buttons */}
      <Section id="buttons" title="Button" note="Pill-shaped · icon slot · sm / md / lg">
        <Card>
          <Row label="primary">
            <Button icon={<Plus aria-hidden />}>Add product</Button>
            <Button size="sm">Verify now</Button>
            <Button size="lg">Open dispatch station</Button>
            <Button disabled>Disabled</Button>
          </Row>
          <Row label="gold">
            <Button variant="gold">Publish</Button>
            <Button variant="gold" icon={<Check aria-hidden />}>
              Call rider
            </Button>
          </Row>
          <Row label="secondary">
            <Button variant="secondary" icon={<Upload aria-hidden />}>
              Import CSV
            </Button>
            <Button variant="secondary" icon={<Printer aria-hidden />}>
              Print label
            </Button>
            <Button variant="secondary" size="sm" icon={<Download aria-hidden />}>
              Export
            </Button>
          </Row>
          <Row label="whatsapp">
            <Button variant="whatsapp" icon={<MessageCircle aria-hidden />}>
              Get updates on WhatsApp
            </Button>
            <Button variant="whatsapp" size="sm">
              Chat with us
            </Button>
          </Row>
          <Row label="on dark">
            <div data-surface="dark" className="flex flex-wrap gap-3 rounded-row bg-ink p-4">
              <Button variant="secondary" onDark>
                Preview
              </Button>
              <Button variant="gold">Publish</Button>
            </div>
          </Row>
        </Card>
      </Section>

      {/* ---------------------------------------------------------------- Pills */}
      <Section id="pills" title="StatusPill & Pill" note="Dot plus label">
        <Card>
          <Row label="StatusPill">
            {(Object.keys(STATUS_META) as Status[]).map((s) => (
              <StatusPill key={s} status={s} />
            ))}
          </Row>
          <Row label="Pill tones">
            <Pill tone="green">Connected</Pill>
            <Pill tone="neutral">Setup needed</Pill>
            <Pill tone="gold">Waiting for DNS</Pill>
            <Pill tone="blue">Pays Thu</Pill>
            <Pill tone="red">Mismatch</Pill>
            <Pill tone="ink">Booked with PostEx</Pill>
            <Pill tone="green" icon={<Check aria-hidden />}>
              Delivers in 2–3 days
            </Pill>
          </Row>
          <Row label="size md">
            <Pill tone="red" size="md">
              Needs review
            </Pill>
            <Pill tone="gold" size="md">
              Cash on delivery · Rs 6,650
            </Pill>
          </Row>
        </Card>
      </Section>

      {/* ------------------------------------------------------------- Couriers */}
      <Section id="couriers" title="CourierChip" note="PostEx · TCS · Leopards · Trax">
        <Card>
          <Row label="sm (tables)">
            {(["postex", "tcs", "leopards", "trax"] as const).map((c) => (
              <CourierChip key={c} courier={c} />
            ))}
          </Row>
          <Row label="md">
            {(["postex", "tcs", "leopards", "trax"] as const).map((c) => (
              <CourierChip key={c} courier={c} size="md" />
            ))}
          </Row>
          <Row label="lg (settings)">
            {(["postex", "tcs", "leopards", "trax"] as const).map((c) => (
              <CourierChip key={c} courier={c} size="lg" />
            ))}
          </Row>
        </Card>
      </Section>

      {/* ---------------------------------------------------------------- Cards */}
      <Section id="cards" title="Card" note="radius 22 · shadow 0 1px 3px">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardTitle>Default</CardTitle>
            <CardDescription>Cards and inputs on paper.</CardDescription>
          </Card>
          <Card variant="dark">
            <CardTitle>Dark</CardTitle>
            <p className="mt-1 text-sm text-paper/70">Hero stats, rider card, scanner.</p>
          </Card>
          <Card variant="warning">
            <CardTitle>Warning</CardTitle>
            <CardDescription>Current onboarding step, DNS pending.</CardDescription>
          </Card>
          <Card variant="danger">
            <Pill tone="red">Needs review</Pill>
            <CardTitle className="mt-2">Danger</CardTitle>
            <CardDescription>Mismatch review and dispute.</CardDescription>
          </Card>
          <Card variant="dangerWash">
            <CardTitle className="text-red">Danger wash</CardTitle>
            <CardDescription>Short or disputed money.</CardDescription>
          </Card>
          <Card variant="highlight">
            <CardTitle>Highlight</CardTitle>
            <CardDescription>Needs attention, tips.</CardDescription>
          </Card>
          <Card variant="success" padding="md">
            <p className="font-semibold">Low return risk</p>
            <p className="mt-1 text-sm">Repeat customer · 3 delivered, 0 returned.</p>
          </Card>
        </div>
      </Section>

      {/* ---------------------------------------------------------------- Stats */}
      <Section id="stats" title="StatCard" note="Fraunces value · sub pill · hero on ink">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            variant="hero"
            label="COD waiting to be collected"
            value={<Money amount={48230000} variant="inherit" />}
            sub={
              <>
                from 147 parcels
                <br />
                across 3 couriers
              </>
            }
            aside={
              <span aria-hidden className="flex h-10 items-end gap-1">
                {[40, 55, 50, 75, 65, 90].map((h, i) => (
                  <span key={i} className="w-2 rounded-t-badge bg-gold" style={{ height: `${h}%`, opacity: 0.35 + i * 0.13 }} />
                ))}
              </span>
            }
          />
          <StatCard label="Orders today" value="64" sub={<Pill tone="green">+18% vs. yesterday</Pill>} />
          <StatCard label="Out for delivery" value="14" sub={<Pill tone="blue">6 arriving by 8 pm</Pill>} />
          <StatCard
            variant="danger"
            label="Short or disputed"
            value={<Money amount={1840000} variant="inherit" />}
            sub="TCS · batch CPR-2291"
          />
        </div>
      </Section>

      {/* --------------------------------------------------------------- Fields */}
      <Section id="fields" title="Field" note="text · mono · select · textarea · prefix/suffix · hint · error">
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="flex flex-col gap-4">
            <p className="text-sm text-mute">On the paper background (checkout):</p>
            <Field label="Phone (rider will call)" prefix="+92" inputMode="tel" placeholder="300 1234567" />
            <Field label="Full name" defaultValue="Hira Malik" autoComplete="name" />
            <SelectField
              label="City"
              valid
              defaultValue="lhr"
              suffix={
                <Pill tone="green" icon={<Check aria-hidden />}>
                  Delivers in 2–3 days
                </Pill>
              }
              options={[
                { value: "lhr", label: "Lahore" },
                { value: "khi", label: "Karachi" },
                { value: "isb", label: "Islamabad" },
              ]}
            />
            <Field label="Search" hideLabel prefix={<Search aria-hidden />} placeholder="Search products or SKU" />
          </div>
          <Card className="flex flex-col gap-4">
            <p className="text-sm text-mute">Inside a card (settings) — inputs switch to paper:</p>
            <Field label="API token (key)" mono readOnly defaultValue="••••••••••••a91f" suffix={<Lock aria-label="Encrypted" />} />
            <Field label="Account number" mono placeholder="e.g. LHE-123456" hint="Find it on your courier dashboard." />
            <SelectField
              label="Courier city for “Sheikhupura Rd”"
              error="Pick a city before this order can be booked."
              placeholder="Pick a city…"
              defaultValue=""
              options={[
                { value: "skp", label: "Sheikhupura" },
                { value: "lhr", label: "Lahore" },
              ]}
            />
            <TextareaField label="Subheading" defaultValue="Hand-finished wool, delivered to your door." />
          </Card>
        </div>
      </Section>

      {/* ------------------------------------------------------------- Controls */}
      <Section id="controls" title="Toggle · Checkbox · Segmented · Chip">
        <Card>
          <Row label="Toggle">
            <Toggle aria-label="Auto-book" defaultChecked />
            <Toggle aria-label="Auto-book off" />
            <Toggle aria-label="Disabled" disabled />
            <Toggle className="w-80" label="Book parcels automatically when I confirm an order" defaultChecked />
          </Row>
          <Row label="Checkbox">
            <Checkbox aria-label="Unchecked" />
            <Checkbox aria-label="Checked" defaultChecked />
            <Checkbox aria-label="Some selected" indeterminate />
            <Checkbox aria-label="Needs a fix" invalid />
            <Checkbox label="Send WhatsApp updates" defaultChecked />
          </Row>
          <Row label="Segmented dark">
            <Segmented
              aria-label="Filter products"
              options={[
                { value: "all", label: "All", count: 48 },
                { value: "active", label: "Active", count: 41 },
                { value: "draft", label: "Draft", count: 4 },
                { value: "low", label: "Low stock", count: 3 },
              ]}
            />
            <Segmented
              aria-label="Dispatch filter"
              size="sm"
              options={[
                { value: "all", label: "All", count: 12 },
                { value: "fix", label: "Needs fix", count: 1 },
                { value: "booked", label: "Booked", count: 24 },
              ]}
            />
          </Row>
          <Row label="Segmented light">
            <Segmented
              aria-label="Hero layout"
              variant="light"
              options={[
                { value: "left", label: "Text left" },
                { value: "center", label: "Centered" },
                { value: "image", label: "Image only" },
              ]}
            />
          </Row>
          <Row label="Chip">
            <ChipDemo />
          </Row>
        </Card>
      </Section>

      {/* ---------------------------------------------------------------- Table */}
      <Section id="table" title="DataRow" note="Fixed-width column helpers · selected and error rows">
        <Card>
          <DataTable label="Ready to ship (sample)" columns={dispatchCols}>
            <DataHeader>
              <DataCell header>
                <Checkbox aria-label="Select all" indeterminate />
              </DataCell>
              <DataCell header>Order</DataCell>
              <DataCell header>Customer</DataCell>
              <DataCell header>Courier</DataCell>
              <DataCell header>Weight</DataCell>
              <DataCell header align="end">
                COD
              </DataCell>
            </DataHeader>
            <DataRowGroup>
              {dispatchRows.map((r) => (
                <DataRow key={r.id} state={r.state}>
                  <DataCell>
                    <Checkbox aria-label={`Select order ${r.id}`} defaultChecked={r.state === "selected"} invalid={r.state === "error"} />
                  </DataCell>
                  <DataCell mono muted>
                    {r.id}
                  </DataCell>
                  <DataCell>
                    <p className="truncate font-semibold">{r.name}</p>
                    <p className={`truncate text-xs ${r.state === "error" ? "text-red" : "text-mute"}`}>{r.city}</p>
                  </DataCell>
                  <DataCell>{r.courier ? <CourierChip courier={r.courier} /> : <Pill tone="red">Fix city</Pill>}</DataCell>
                  <DataCell mono muted>
                    {r.kg} kg
                  </DataCell>
                  <DataCell align="end">
                    <Money amount={r.cod} />
                  </DataCell>
                </DataRow>
              ))}
            </DataRowGroup>
          </DataTable>
        </Card>
      </Section>

      {/* ------------------------------------------------------------- Pipeline */}
      <Section id="pipeline" title="PipelineBar" note="Proportional segments plus legend counts">
        <div className="flex flex-col gap-5">
          <Card>
            <CardTitle>Parcels in motion</CardTitle>
            <CardDescription>Count format (dashboard).</CardDescription>
            <PipelineBar
              className="mt-5"
              label="Parcels by stage"
              segments={[
                { key: "booked", label: "Booked", value: 12, tone: "sand" },
                { key: "picked", label: "Picked up", value: 9, tone: "blueSoft" },
                { key: "transit", label: "In transit", value: 38, tone: "blue" },
                { key: "out", label: "Out for delivery", value: 14, tone: "gold" },
                { key: "delivered", label: "Delivered", value: 167, tone: "green" },
                { key: "returned", label: "Returned", value: 5, tone: "red" },
              ]}
            />
          </Card>
          <Card>
            <CardTitle>Where your COD money is</CardTitle>
            <CardDescription>Money format (COD ledger).</CardDescription>
            <PipelineBar
              className="mt-5"
              format="money"
              label="COD money flow"
              segments={[
                { key: "remitted", label: "Remitted to you", value: 27060000, tone: "green" },
                { key: "held", label: "Held by couriers", value: 6440000, tone: "blue" },
                { key: "customers", label: "Still with customers", value: 12890000, tone: "gold" },
                { key: "short", label: "Short", value: 1840000, tone: "red" },
              ]}
            />
          </Card>
        </div>
      </Section>

      {/* ------------------------------------------------------------- Timeline */}
      <Section id="timeline" title="Timeline" note="Done · current · upcoming, either order">
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardTitle>Parcel journey</CardTitle>
            <CardDescription>Newest first (order detail).</CardDescription>
            <Timeline
              className="mt-5"
              label="Parcel journey, newest first"
              steps={[
                { id: "d", title: "Delivered", meta: "Expected today by 8 pm", status: "upcoming" },
                { id: "o", title: "Out for delivery · Lahore", meta: "Today 9:10 am · Rider", status: "current" },
                { id: "h", title: "Arrived at Lahore hub", meta: "Today 6:20 am", status: "done" },
                { id: "p", title: "Picked up from store", meta: "Yesterday 4:40 pm", status: "done" },
                { id: "b", title: "Booked with PostEx", meta: "Yesterday 10:02 am · label printed", status: "done" },
              ]}
            />
          </Card>
          <Card>
            <CardTitle>Parcel journey</CardTitle>
            <CardDescription>Oldest first (customer tracking).</CardDescription>
            <Timeline
              className="mt-5"
              label="Parcel journey, oldest first"
              steps={[
                { id: "1", title: "Order placed", meta: "Today · 9:41 pm", status: "done" },
                { id: "2", title: "Packed", meta: "Today · 10:05 pm", status: "done" },
                { id: "3", title: "Handed to PostEx", meta: "Tracking PE-00000000", metaMono: true, status: "current" },
                { id: "4", title: "Out for delivery", meta: "Tomorrow", status: "upcoming" },
                { id: "5", title: "Delivered · pay rider Rs 6,650", meta: "Thu 3 Dec", status: "upcoming" },
              ]}
            />
          </Card>
        </div>
      </Section>

      {/* ---------------------------------------------------------------- Money */}
      <Section id="money" title="Money & Meter" note="Integer paisa in, formatted once">
        <Card>
          <Row label="mono">
            <Money amount={645000} />
            <Money amount={48230000} />
            <Money amount={645050} />
            <Money amount={-20000} />
            <Money amount={120000} currency="AED" />
          </Row>
          <Row label="display">
            <Money amount={665000} variant="display" className="text-stat" />
            <Money amount={665000} variant="display" className="text-heading" />
          </Row>
          <Row label="Meter">
            <div className="flex w-80 flex-col gap-3">
              <Meter label="Stock" value={37} max={60} valueText="37 in stock" />
              <Meter label="Stock" value={5} max={60} tone="red" valueText="5 in stock" />
              <Meter label="Free delivery" value={6450} max={10000} tone="gold" size="md" valueText="Rs 3,550 more for free delivery" />
              <div data-surface="dark" className="rounded-row bg-ink p-3">
                <Meter label="Plan usage" value={1240} max={2000} tone="gold" onDark />
              </div>
            </div>
          </Row>
          <Row label="Avatar">
            <Avatar>N</Avatar>
            <Avatar tone="ink" size="sm">
              P
            </Avatar>
            <Avatar tone="red" shape="circle" size="lg">
              H
            </Avatar>
          </Row>
        </Card>
      </Section>

      {/* -------------------------------------------------------------- Sidebar */}
      <Section id="sidebar" title="Sidebar" note="Store switcher · nav with badges · plan meter">
        <div className="h-180 overflow-hidden rounded-card border border-line">
          <Sidebar
            store={{ name: "Noor Textiles", host: "noortextiles.crackastore.com" }}
            items={nav}
            activeHref="/admin/products"
            plan={{ name: "Growth plan", used: 1240, limit: 2000, unit: "orders this month" }}
          />
        </div>
      </Section>

      {/* ---------------------------------------------------------------- Phone */}
      <Section id="phone" title="PhoneFrame" note="Merchant theme injected as --store-* vars">
        <div className="flex flex-wrap gap-8">
          <PhoneFrame
            theme={demoTheme}
            bottomBar={
              <>
                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-xs text-mute">Total to pay on delivery</p>
                    <p className="text-2xs text-mute">incl. Rs 200 delivery</p>
                  </div>
                  <Money amount={665000} variant="display" className="text-heading" />
                </div>
                <Button variant="store" size="lg" fullWidth className="mt-3">
                  Place order
                </Button>
              </>
            }
          >
            <div className="flex items-center gap-3 py-2">
              <span className="font-display text-heading font-semibold tracking-display">Checkout</span>
              <span className="ms-auto font-display text-title text-store-primary italic">Noor</span>
            </div>
            <div className="mt-3 flex flex-col gap-3">
              <Field label="Phone (rider will call)" prefix="+92" inputMode="tel" defaultValue="300 1234567" />
              <Field label="Full name" defaultValue="Hira Malik" />
              <Field label="Full address" defaultValue="House 14, Street 7, Gulberg III" />
            </div>
          </PhoneFrame>

          <PhoneFrame
            theme={{ ...demoTheme, primary: "#2D6A6A" }}
            bottomBar={
              <Button variant="whatsapp" size="lg" fullWidth icon={<MessageCircle aria-hidden />}>
                Get updates on WhatsApp
              </Button>
            }
          >
            <p className="pt-3 font-display text-hero font-semibold tracking-display-lg text-store-primary">
              Order placed.
            </p>
            <p className="mt-1 text-sm text-mute">Same shell, different merchant colour.</p>
            <Timeline
              className="mt-6"
              label="Parcel journey"
              steps={[
                { id: "1", title: "Order placed", meta: "Today · 9:41 pm", status: "done" },
                { id: "2", title: "Handed to courier", status: "current" },
                { id: "3", title: "Delivered", status: "upcoming" },
              ]}
            />
          </PhoneFrame>
        </div>
      </Section>
    </div>
  );
}
