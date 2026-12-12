"use client";

import { Field, Segmented, Toggle, cx, isSafeColor, type StoreTheme } from "@crackastore/ui";
import { Check, ChevronDown, Search } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { SOCIAL_LABELS } from "@/components/storefront/social-icons";
import { storeButtonClass } from "@/components/storefront/store-button";
import { StripeArt } from "@/components/stripe-art";
import {
  FONT_KEYS,
  FONT_PAIRS,
  STORE_FONTS,
  THEME_PRESETS,
  applyStoreTheme,
  featuredStoreThemes,
  fontFamily,
  matchStoreTheme,
  moreStoreThemes,
  normaliseSocial,
  normaliseWhatsappNumber,
  storeLookAttrs,
  storeLookStyle,
  type ButtonShape,
  type ButtonStyle,
  type CardAspect,
  type Corners,
  type FontKey,
  type HeadingWeight,
  type InputCorners,
  type InputStyle,
  type Size,
  type StoreDesign,
  type StoreLook,
  type StoreThemePreset,
  type TextCase,
} from "@/lib/storefront/design";
import { ImageField } from "./image-field";

const COLOR_FIELDS: Array<{ key: keyof StoreTheme; label: string; hint: string }> = [
  { key: "primary", label: "Primary", hint: "Buttons, announcement bar, prices on sale" },
  { key: "onPrimary", label: "Text on primary", hint: "Must be readable on the primary colour" },
  { key: "background", label: "Background", hint: "Page background" },
  { key: "secondary", label: "Secondary", hint: "Banners and highlights" },
  { key: "accent", label: "Accent", hint: "Stars, art and small details" },
];

const SIZE_OPTIONS: Array<{ value: Size; label: string }> = [
  { value: "sm", label: "Small" },
  { value: "md", label: "Medium" },
  { value: "lg", label: "Large" },
];
const CASE_OPTIONS: Array<{ value: TextCase; label: string }> = [
  { value: "normal", label: "As typed" },
  { value: "upper", label: "CAPITALS" },
];

/** WCAG contrast ratio between two hex colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const h = hex.length === 4 ? hex.replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3") : hex;
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(h.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x! + 0.05) / (y! + 0.05);
}

/** A collapsible group; the panel is long, so only the first few start open. */
function Group({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group/g border-t border-line first:border-t-0">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-3.5 [&::-webkit-details-marker]:hidden">
        <h3 className="font-mono text-2xs tracking-label text-mute uppercase">{title}</h3>
        <ChevronDown aria-hidden className="size-4 text-mute transition group-open/g:rotate-180" />
      </summary>
      <div className="flex flex-col gap-4 pb-5">{children}</div>
    </details>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <Segmented<T> aria-label={label} variant="light" size="sm" fullWidth value={value} onValueChange={onChange} options={options} />
    </div>
  );
}

export function ThemePanel({ look, onChange }: { look: StoreLook; onChange: (look: StoreLook, coalesce?: string) => void }) {
  const { theme, design } = look;
  const setDesign = (patch: Partial<StoreDesign>, coalesce?: string) => onChange({ theme, design: { ...design, ...patch } }, coalesce);
  const ratio = isSafeColor(theme.primary) && isSafeColor(theme.onPrimary) ? contrast(theme.primary, theme.onPrimary) : 21;
  const current = matchStoreTheme(look);
  const [applied, setApplied] = useState<string | null>(null);

  return (
    <div className="flex flex-col">
      <Group title="Themes" open>
        <p className="text-xs text-mute">
          A complete look: colours, fonts, buttons and inputs. Your logo, icon, social links and WhatsApp button stay. Fine-tune anything below.
        </p>
        <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Recommended themes">
          {featuredStoreThemes().map((t) => (
            <ThemeCard
              key={t.id}
              preset={t}
              look={look}
              active={current === t.id}
              showDescription
              onApply={() => {
                onChange(applyStoreTheme(look, t));
                setApplied(t.name);
              }}
            />
          ))}
        </div>
        <Group title="More looks">
          <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="More themes">
            {moreStoreThemes().map((t) => (
              <ThemeCard
                key={t.id}
                preset={t}
                look={look}
                active={current === t.id}
                onApply={() => {
                  onChange(applyStoreTheme(look, t));
                  setApplied(t.name);
                }}
              />
            ))}
          </div>
        </Group>
        <p role="status" className="min-h-4 text-xs text-mute">
          {applied ? `${applied} applied. Undo (Ctrl+Z) brings your previous look back.` : ""}
        </p>
      </Group>

      <Group title="Colours" open>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Colour palettes">
          {THEME_PRESETS.map((p) => {
            const active = (Object.keys(p.theme) as Array<keyof StoreTheme>).every((k) => p.theme[k].toLowerCase() === theme[k].toLowerCase());
            return (
              <button
                key={p.name}
                type="button"
                aria-pressed={active}
                aria-label={`${p.name} colours`}
                onClick={() => onChange({ theme: p.theme, design })}
                className={cx("rounded-input border p-2 text-start hover:border-ink", active ? "border-ink ring-1 ring-ink" : "border-line")}
              >
                <span className="flex h-6 overflow-hidden rounded-segment">
                  {[p.theme.primary, p.theme.secondary, p.theme.accent, p.theme.background].map((c, i) => (
                    <span key={i} className="flex-1" style={{ background: c }} />
                  ))}
                </span>
                <span className="mt-1.5 flex items-center gap-1 text-xs font-medium">
                  {active ? <Check aria-hidden className="size-3" /> : null}
                  {p.name}
                </span>
              </button>
            );
          })}
        </div>
        <ColorInputs theme={theme} onChange={(t, key) => onChange({ theme: t, design }, `theme.${key}`)} />
        {ratio < 4.5 ? (
          <p role="status" className="rounded-row bg-red-wash px-3 py-2 text-xs text-red">
            Text on primary is hard to read (contrast {ratio.toFixed(1)}:1, aim for 4.5:1).
          </p>
        ) : null}
      </Group>

      <Group title="Fonts" open>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Pairings</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Font pairings">
            {FONT_PAIRS.map((p) => {
              const active = design.headingFont === p.heading && design.bodyFont === p.body;
              return (
                <button
                  key={p.name}
                  type="button"
                  aria-pressed={active}
                  title={`${STORE_FONTS[p.heading].label} + ${STORE_FONTS[p.body].label}`}
                  onClick={() => setDesign({ headingFont: p.heading, bodyFont: p.body })}
                  className={cx(
                    "rounded-pill border px-2.5 py-1 text-xs hover:border-ink",
                    active ? "border-brand bg-brand text-brand-fg" : "border-line",
                  )}
                  style={{ fontFamily: fontFamily(p.heading) }}
                >
                  {p.name}
                </button>
              );
            })}
          </div>
        </div>
        <FontPicker label="Heading font" value={design.headingFont} sample="Handwoven shawls" onChange={(headingFont) => setDesign({ headingFont })} />
        <FontPicker label="Body font" value={design.bodyFont} sample="Soft wool, made to last." onChange={(bodyFont) => setDesign({ bodyFont })} />
        <Choice<HeadingWeight>
          label="Heading weight"
          value={design.headingWeight}
          onChange={(headingWeight) => setDesign({ headingWeight })}
          options={[{ value: "regular", label: "Light" }, { value: "semibold", label: "Medium" }, { value: "bold", label: "Bold" }]}
        />
        <Choice<TextCase> label="Heading letters" value={design.headingCase} onChange={(headingCase) => setDesign({ headingCase })} options={CASE_OPTIONS} />
        <Choice<Size> label="Heading size" value={design.headingSize} onChange={(headingSize) => setDesign({ headingSize })} options={SIZE_OPTIONS} />
        <Choice<Size> label="Text size" value={design.textSize} onChange={(textSize) => setDesign({ textSize })} options={SIZE_OPTIONS} />
      </Group>

      <Group title="Buttons">
        <Sample look={look}>
          <span className={storeButtonClass("solid", false)}>Add to cart</span>
          <span className={storeButtonClass("outline", false)}>Buy now</span>
        </Sample>
        <Choice<ButtonStyle>
          label="Button style"
          value={design.buttonStyle}
          onChange={(buttonStyle) => setDesign({ buttonStyle })}
          options={[{ value: "solid", label: "Filled" }, { value: "outline", label: "Outline" }]}
        />
        <Choice<ButtonShape>
          label="Button shape"
          value={design.buttons}
          onChange={(buttons) => setDesign({ buttons })}
          options={[{ value: "pill", label: "Pill" }, { value: "rounded", label: "Rounded" }, { value: "square", label: "Square" }]}
        />
        <Choice<Size> label="Button size" value={design.buttonSize} onChange={(buttonSize) => setDesign({ buttonSize })} options={SIZE_OPTIONS} />
        <Choice<TextCase> label="Button letters" value={design.buttonCase} onChange={(buttonCase) => setDesign({ buttonCase })} options={CASE_OPTIONS} />
      </Group>

      <Group title="Inputs">
        <Sample look={look}>
          <span data-field="" className="flex h-11 w-full items-center gap-2 border border-ink/20 bg-card px-3.5 text-sm text-ink/60">
            <Search aria-hidden className="size-4" /> Search products
          </span>
        </Sample>
        <p className="-mt-2 text-xs text-mute">Search, checkout and every other box a customer types in.</p>
        <Choice<InputStyle>
          label="Input style"
          value={design.inputStyle}
          onChange={(inputStyle) => setDesign({ inputStyle })}
          options={[{ value: "outline", label: "Outlined" }, { value: "filled", label: "Filled" }, { value: "underline", label: "Underlined" }]}
        />
        {design.inputStyle !== "underline" ? (
          <Choice<InputCorners>
            label="Input corners"
            value={design.inputCorners}
            onChange={(inputCorners) => setDesign({ inputCorners })}
            options={[{ value: "sharp", label: "Sharp" }, { value: "soft", label: "Soft" }, { value: "round", label: "Round" }, { value: "pill", label: "Pill" }]}
          />
        ) : null}
      </Group>

      <Group title="Logo and icon">
        <ImageField
          label="Logo"
          kind="logo"
          hint="PNG or WebP with a transparent background works best. Without one, your store name is shown."
          value={design.logo}
          onChange={(logo) => setDesign({ logo }, logo && design.logo?.key === logo.key ? "logo" : undefined)}
          compact
        />
        {design.logo ? (
          <>
            <RangeRow label="Logo height on computers" min={20} max={120} value={design.logoHeight} onChange={(logoHeight) => setDesign({ logoHeight }, "logoHeight")} />
            <RangeRow label="Logo height on phones" min={16} max={64} value={design.logoMobileHeight} onChange={(logoMobileHeight) => setDesign({ logoMobileHeight }, "logoMobileHeight")} />
            <Toggle label="Show the logo in the footer" checked={design.footerLogo} onCheckedChange={(footerLogo) => setDesign({ footerLogo })} />
          </>
        ) : null}
        <ImageField
          label="Browser icon"
          kind="icon"
          hint="Shown in browser tabs and when customers save your store to their phone. A square image, at least 192 × 192."
          value={design.favicon}
          onChange={(favicon) => setDesign({ favicon })}
          compact
        />
      </Group>

      <Group title="Corners and product cards">
        <Choice<Corners>
          label="Corners of cards, photos and panels"
          value={design.corners}
          onChange={(corners) => setDesign({ corners })}
          options={[{ value: "sharp", label: "Sharp" }, { value: "soft", label: "Soft" }, { value: "round", label: "Round" }]}
        />
        <Choice<CardAspect>
          label="Product photo shape"
          value={design.cardAspect}
          onChange={(cardAspect) => setDesign({ cardAspect })}
          options={[{ value: "square", label: "Square" }, { value: "portrait", label: "Portrait" }, { value: "landscape", label: "Wide" }]}
        />
        <Toggle label="Show discount badge" checked={design.saleBadge} onCheckedChange={(saleBadge) => setDesign({ saleBadge })} />
      </Group>

      <Group title="Social">
        <SocialInputs social={design.social} onChange={(social, key) => setDesign({ social }, `social.${key}`)} />
        <p className="text-xs text-mute">Shown in the footer. A profile link or an @handle.</p>
      </Group>

      <Group title="WhatsApp button">
        <Toggle
          label="Show floating WhatsApp button"
          checked={design.whatsappButton.enabled}
          onCheckedChange={(enabled) => setDesign({ whatsappButton: { ...design.whatsappButton, enabled } })}
        />
        {design.whatsappButton.enabled ? (
          <WhatsAppButtonFields
            value={design.whatsappButton}
            onChange={(whatsappButton, coalesce) => setDesign({ whatsappButton }, coalesce)}
          />
        ) : null}
      </Group>
    </div>
  );
}

/** A small piece of storefront painted with the current look. */
function Sample({ look, children }: { look: StoreLook; children: ReactNode }) {
  return (
    <div
      aria-hidden
      {...storeLookAttrs(look.design)}
      style={storeLookStyle(look)}
      className="pointer-events-none flex flex-wrap items-center gap-2 rounded-row border border-line bg-store-bg p-3 font-sans text-ink [zoom:0.8]"
    >
      {children}
    </div>
  );
}

/** A theme as a miniature storefront: header, headline, button and two product tiles. */
function ThemeCard({
  preset,
  look,
  active,
  onApply,
  showDescription = false,
}: {
  preset: StoreThemePreset;
  look: StoreLook;
  active: boolean;
  onApply: () => void;
  showDescription?: boolean;
}) {
  const next = applyStoreTheme(look, preset);
  const tile = { square: "aspect-square", portrait: "aspect-[4/5]", landscape: "aspect-[4/3]" }[next.design.cardAspect];
  const heading = { fontWeight: "var(--store-heading-weight)", textTransform: "var(--store-heading-case)" } as const;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      aria-label={`${preset.name} theme: ${preset.description}`}
      onClick={onApply}
      className={cx(
        "group flex flex-col overflow-hidden rounded-row border text-start transition hover:border-ink",
        active ? "border-ink ring-1 ring-ink" : "border-line",
      )}
    >
      <span
        aria-hidden
        {...storeLookAttrs(next.design)}
        style={storeLookStyle(next)}
        className="pointer-events-none block h-36 overflow-hidden bg-store-bg font-sans text-ink"
      >
        <span className="block origin-top-left [zoom:0.5]">
          <span className="flex items-center justify-between border-b border-ink/10 px-4 py-2.5">
            <span className="font-display text-lg italic" style={heading}>Your store</span>
            <span className="flex gap-1.5">
              <span className="size-2 rounded-full bg-store-primary" />
              <span className="size-2 rounded-full bg-store-secondary" />
              <span className="size-2 rounded-full bg-store-accent" />
            </span>
          </span>
          <span className="block px-4 pt-4">
            <span className="block font-display text-heading tracking-display" style={heading}>New season</span>
            <span className="mt-1 block text-sm opacity-75">Handmade, delivered across Pakistan.</span>
            <span className={storeButtonClass("solid", false, "mt-3")}>Shop now</span>
          </span>
          <span className="grid grid-cols-2 gap-2 px-4 pt-4">
            <span className={cx("relative block overflow-hidden rounded-card", tile)}>
              <StripeArt art={{ base: next.theme.secondary, stripe: next.theme.accent }} kind="kameez" className="absolute inset-0 size-full" />
            </span>
            <span className={cx("relative block overflow-hidden rounded-card", tile)}>
              <StripeArt art={{ base: next.theme.primary, stripe: next.theme.accent }} kind="kurta" className="absolute inset-0 size-full" />
            </span>
          </span>
        </span>
      </span>
      <span className="flex flex-col gap-0.5 border-t border-line px-2.5 py-2">
        <span className="flex items-center gap-1 text-xs font-semibold">
          {active ? <Check aria-hidden className="size-3.5 shrink-0" /> : null}
          <span className="min-w-0 truncate">{preset.name}</span>
          <span className="ms-auto text-2xs font-medium text-mute opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
            {active ? "Applied" : "Apply"}
          </span>
        </span>
        {showDescription ? <span className="line-clamp-2 text-2xs font-medium text-mute">{preset.description}</span> : null}
      </span>
    </button>
  );
}

/** Every store font, shown in itself, grouped by style. */
function FontPicker({ label, value, sample, onChange }: { label: string; value: FontKey; sample: string; onChange: (f: FontKey) => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const groups: Array<{ title: string; kind: (typeof STORE_FONTS)[FontKey]["kind"] }> = [
    { title: "Serif", kind: "serif" },
    { title: "Sans serif", kind: "sans" },
    { title: "Display", kind: "display" },
  ];
  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-label`} className="text-sm font-medium">{label}</span>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-labelledby={`${id}-label ${id}-value`}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-input border border-line px-3 py-2 text-start hover:border-ink"
      >
        <span className="min-w-0 flex-1">
          <span id={`${id}-value`} className="block truncate text-md" style={{ fontFamily: fontFamily(value) }}>
            {STORE_FONTS[value].label}
          </span>
          <span className="block truncate text-xs text-mute" style={{ fontFamily: fontFamily(value) }}>{sample}</span>
        </span>
        <ChevronDown aria-hidden className={cx("size-4 shrink-0 text-mute transition", open && "rotate-180")} />
      </button>
      {open ? (
        <div id={`${id}-list`} role="radiogroup" aria-labelledby={`${id}-label`} className="max-h-72 overflow-y-auto rounded-input border border-line p-1">
          {groups.map((g) => (
            <div key={g.kind} role="group" aria-label={g.title}>
              <p className="px-2 pt-2 pb-1 font-mono text-2xs tracking-label text-mute uppercase">{g.title}</p>
              {FONT_KEYS.filter((k) => STORE_FONTS[k].kind === g.kind).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={k === value}
                  onClick={() => {
                    onChange(k);
                    setOpen(false);
                  }}
                  className={cx("flex w-full items-center gap-2 rounded-segment px-2 py-1.5 text-start text-md hover:bg-paper", k === value && "bg-gold-wash")}
                  style={{ fontFamily: fontFamily(k) }}
                >
                  <span className="flex-1 truncate">{STORE_FONTS[k].label}</span>
                  {k === value ? <Check aria-hidden className="size-3.5 shrink-0" /> : null}
                </button>
              ))}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function RangeRow({ label, min, max, value, onChange }: { label: string; min: number; max: number; value: number; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        <span className="font-mono text-xs text-mute">{value}px</span>
      </div>
      <input id={id} type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-ink" />
    </div>
  );
}

/** Hex inputs keep a local draft so half-typed colours never reach the preview. */
function ColorInputs({ theme, onChange }: { theme: StoreTheme; onChange: (t: StoreTheme, key: keyof StoreTheme) => void }) {
  const [draft, setDraft] = useState(theme);
  // Presets, themes, undo and discard replace the colours from outside.
  const [seen, setSeen] = useState(theme);
  if (seen !== theme) {
    setSeen(theme);
    setDraft(theme);
  }
  const set = (key: keyof StoreTheme, value: string) => {
    const next = { ...draft, [key]: value };
    setDraft(next);
    if (isSafeColor(value)) onChange({ ...theme, [key]: value }, key);
  };
  return (
    <div className="flex flex-col gap-3">
      {COLOR_FIELDS.map((f) => (
        <div key={f.key} className="flex items-end gap-2">
          <input
            type="color"
            aria-label={`${f.label} colour picker`}
            value={isSafeColor(draft[f.key]) && draft[f.key].length === 7 ? draft[f.key] : "#000000"}
            onChange={(e) => set(f.key, e.target.value.toUpperCase())}
            className="mb-1 size-9 shrink-0 cursor-pointer rounded-full border border-line bg-transparent"
          />
          <Field
            className="flex-1"
            label={f.label}
            mono
            size="sm"
            value={draft[f.key]}
            maxLength={7}
            invalid={!isSafeColor(draft[f.key])}
            title={f.hint}
            onChange={(e) => set(f.key, e.target.value.trim())}
          />
        </div>
      ))}
    </div>
  );
}

function WhatsAppButtonFields({
  value,
  onChange,
}: {
  value: StoreDesign["whatsappButton"];
  onChange: (next: StoreDesign["whatsappButton"], coalesce?: string) => void;
}) {
  const [numberDraft, setNumberDraft] = useState(value.number);
  const [numberError, setNumberError] = useState<string | undefined>();
  const [seen, setSeen] = useState(value.number);
  if (seen !== value.number) {
    setSeen(value.number);
    setNumberDraft(value.number);
  }
  return (
    <>
      <Field
        label="Prefill message"
        value={value.message}
        onChange={(e) => onChange({ ...value, message: e.target.value.slice(0, 200) }, "wa.message")}
        hint="Leave empty for “Hi {store}, I want to place an order.”"
      />
      <Field
        label="WhatsApp number"
        value={numberDraft}
        placeholder="0300 1234567"
        error={numberError}
        onChange={(e) => setNumberDraft(e.target.value.slice(0, 24))}
        onBlur={() => {
          const raw = numberDraft.trim();
          const clean = normaliseWhatsappNumber(raw);
          setNumberError(raw && !clean ? "Enter a mobile number like 0300 1234567." : undefined);
          setNumberDraft(clean || (raw ? numberDraft : ""));
          if (!raw || clean) onChange({ ...value, number: clean }, "wa.number");
        }}
        hint="Leave empty to use Settings → Store. Pakistani mobiles like 0300 1234567."
      />
      <p className="text-xs text-mute">
        {value.number.trim()
          ? `Opens ${value.number.trim()}.`
          : "Uses the number in Settings → Store. Add one there if both are empty."}
      </p>
    </>
  );
}

function SocialInputs({ social, onChange }: { social: StoreDesign["social"]; onChange: (s: StoreDesign["social"], key: string) => void }) {
  const keys = Object.keys(SOCIAL_LABELS) as Array<keyof StoreDesign["social"]>;
  const [draft, setDraft] = useState(social);
  const [errors, setErrors] = useState<Partial<Record<keyof StoreDesign["social"], string>>>({});
  const [seen, setSeen] = useState(social);
  if (seen !== social) {
    setSeen(social);
    setDraft(social);
  }
  return (
    <div className="flex flex-col gap-3">
      {keys.map((k) => (
        <Field
          key={k}
          label={SOCIAL_LABELS[k]}
          size="sm"
          value={draft[k]}
          placeholder={k === "tiktok" ? "@yourstore" : `https://${k}.com/yourstore`}
          error={errors[k]}
          onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
          onBlur={() => {
            const raw = draft[k].trim();
            const clean = normaliseSocial(k, raw);
            setErrors((er) => ({ ...er, [k]: raw && !clean ? `That doesn’t look like a ${SOCIAL_LABELS[k]} profile.` : undefined }));
            if (!raw || clean) {
              setDraft({ ...draft, [k]: clean });
              if (clean !== social[k]) onChange({ ...social, [k]: clean }, k);
            }
          }}
        />
      ))}
    </div>
  );
}
