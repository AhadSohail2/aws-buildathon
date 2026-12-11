"use client";

import { Field, IconButton, Segmented, SelectField, TextareaField, Toggle, cx, type StoreTheme } from "@crackastore/ui";
import { ChevronDown, ChevronUp, Copy, Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { FeatureIconGlyph, sectionColorValue } from "@/components/storefront/sections";
import type { Block, FeatureIcon, ImageRef, SectionColor } from "@/lib/storefront/blocks";
import { BLOCK_DEFS, ICON_OPTIONS, SECTION_COLOR_LABELS, SECTION_COLORS, type FieldDef } from "@/lib/storefront/schema";
import { safeLinkHref } from "@/lib/storefront/validate";
import { ImageField } from "./image-field";

type Obj = Record<string, unknown>;

export interface FieldContext {
  theme: StoreTheme;
  collections: string[];
  /** Suggestions for link fields: store paths merchants usually want. */
  links: Array<{ value: string; label: string }>;
}

/** Settings for the selected section, generated from its schema. */
export function BlockSettings({
  block,
  ctx,
  onChange,
}: {
  block: Block;
  ctx: FieldContext;
  /** coalesce: a key so rapid typing in one field becomes one undo step. */
  onChange: (patch: Obj, coalesce?: string) => void;
}) {
  const def = BLOCK_DEFS[block.type];
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-mute">{def.description}</p>
      <Fields fields={def.fields} value={block as unknown as Obj} ctx={ctx} onChange={onChange} path={block.id} />
    </div>
  );
}

function Fields({ fields, value, ctx, onChange, path }: { fields: FieldDef[]; value: Obj; ctx: FieldContext; onChange: (patch: Obj, coalesce?: string) => void; path: string }) {
  return (
    <>
      {fields.map((f) => {
        if (f.showIf && !f.showIf(value)) return null;
        return (
          <div key={f.key} className="flex flex-col gap-4">
            {f.group ? <p className="mt-2 border-t border-line pt-4 font-mono text-2xs tracking-label text-mute uppercase">{f.group}</p> : null}
            <FieldControl field={f} value={value[f.key]} ctx={ctx} path={`${path}.${f.key}`} onChange={(v, coalesce) => onChange({ [f.key]: v }, coalesce)} />
          </div>
        );
      })}
    </>
  );
}

function FieldControl({
  field: f,
  value,
  ctx,
  path,
  onChange,
}: {
  field: FieldDef;
  value: unknown;
  ctx: FieldContext;
  path: string;
  onChange: (value: unknown, coalesce?: string) => void;
}) {
  switch (f.kind) {
    case "text": {
      const v = typeof value === "string" ? value : "";
      const counter = v.length > f.max * 0.8 ? `${v.length}/${f.max}` : undefined;
      return f.multiline ? (
        <TextareaField label={f.label} rows={f.rows ?? 3} value={v} maxLength={f.max} hint={counter ?? f.hint} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value, path)} />
      ) : (
        <Field label={f.label} value={v} maxLength={f.max} hint={counter ?? f.hint} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value, path)} />
      );
    }
    case "richtext":
      return (
        <TextareaField
          label={f.label}
          rows={f.rows ?? 8}
          value={typeof value === "string" ? value : ""}
          maxLength={f.max}
          hint="## heading · **bold** · *italic* · - list · [link](/path)"
          onChange={(e) => onChange(e.target.value, path)}
        />
      );
    case "href":
      return <LinkField label={f.label} optional={f.optional} value={typeof value === "string" ? value : ""} suggestions={ctx.links} onChange={(v) => onChange(v, path)} />;
    case "choice":
      return f.display === "select" ? (
        <SelectField label={f.label} size="sm" value={String(value)} hint={f.hint} onChange={(e) => onChange(e.target.value)} options={f.options} />
      ) : (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{f.label}</span>
          <Segmented aria-label={f.label} variant="light" size="sm" fullWidth value={String(value)} onValueChange={(v) => onChange(v)} options={f.options} />
          {f.hint ? <p className="text-xs text-mute">{f.hint}</p> : null}
        </div>
      );
    case "count":
      return (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{f.label}</span>
          <Segmented
            aria-label={f.label}
            variant="light"
            size="sm"
            fullWidth
            value={String(value)}
            onValueChange={(v) => onChange(Number(v))}
            options={f.options.map((n) => ({ value: String(n), label: String(n) }))}
          />
        </div>
      );
    case "range":
      return <RangeField label={f.label} min={f.min} max={f.max} step={f.step} unit={f.unit} value={typeof value === "number" ? value : f.min} onChange={(v) => onChange(v, path)} />;
    case "toggle":
      return (
        <div className="flex flex-col gap-1">
          <Toggle label={f.label} checked={Boolean(value)} onCheckedChange={(v) => onChange(v)} />
          {f.hint ? <p className="ps-12 text-xs text-mute">{f.hint}</p> : null}
        </div>
      );
    case "color":
      return <ColorPicker label={f.label} value={value as SectionColor} theme={ctx.theme} onChange={(c) => onChange(c)} />;
    case "image":
      return <ImageField label={f.label} hint={f.hint} value={(value as ImageRef | null) ?? null} onChange={(img) => onChange(img, img && value && (value as ImageRef).key === img.key ? path : undefined)} />;
    case "icon":
      return <IconPicker label={f.label} value={value as FeatureIcon} onChange={(v) => onChange(v)} />;
    case "collection": {
      const v = typeof value === "string" ? value : "";
      const options = [...new Set([...ctx.collections, ...(v ? [v] : [])])].map((c) => ({ value: c, label: c }));
      return (
        <SelectField
          label={f.label}
          size="sm"
          value={v}
          placeholder={options.length ? "Pick a collection" : "No collections yet"}
          hint={f.hint ?? (options.length ? undefined : "Set a collection on your products first.")}
          onChange={(e) => onChange(e.target.value)}
          options={options}
        />
      );
    }
    case "list":
      return <ListField field={f} value={Array.isArray(value) ? (value as Obj[]) : []} ctx={ctx} path={path} onChange={onChange} />;
  }
}

function LinkField({
  label,
  optional,
  value,
  suggestions,
  onChange,
}: {
  label: string;
  optional?: boolean;
  value: string;
  suggestions: FieldContext["links"];
  onChange: (v: string) => void;
}) {
  const list = useId();
  const [touched, setTouched] = useState(false);
  const empty = !value.trim();
  const invalid = !empty && safeLinkHref(value, "\u0000") === "\u0000";
  return (
    <>
      <Field
        label={label}
        mono
        size="sm"
        value={value}
        list={list}
        placeholder={optional ? "None" : "/collections/all"}
        invalid={touched && (invalid || (!optional && empty))}
        error={touched && invalid ? "Use a store path like /collections/sale, or a full https:// link." : touched && !optional && empty ? "Add a link." : undefined}
        hint={!touched || !invalid ? "Pick a page or paste a link." : undefined}
        onBlur={() => setTouched(true)}
        onChange={(e) => onChange(e.target.value)}
      />
      <datalist id={list}>
        {suggestions.map((s) => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </datalist>
    </>
  );
}

function RangeField({ label, min, max, step, unit, value, onChange }: { label: string; min: number; max: number; step: number; unit?: string; value: number; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        <span className="font-mono text-xs text-mute">{value}{unit}</span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-ink" />
    </div>
  );
}

export function ColorPicker({ label, value, theme, onChange }: { label: string; value: SectionColor; theme: StoreTheme; onChange: (c: SectionColor) => void }) {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-2.5">
        {SECTION_COLORS.map((c) => (
          <label key={c} className="cursor-pointer" title={SECTION_COLOR_LABELS[c]}>
            <input type="radio" name={name} value={c} checked={value === c} onChange={() => onChange(c)} className="peer sr-only" />
            <span className="sr-only">{SECTION_COLOR_LABELS[c]}</span>
            <span
              aria-hidden
              className="block size-9 rounded-full border border-line ring-offset-2 peer-checked:ring-2 peer-checked:ring-ink peer-focus-visible:outline-2 peer-focus-visible:outline-focus"
              style={{ background: sectionColorValue(c, theme) }}
            />
          </label>
        ))}
      </div>
      <p className="text-xs text-mute">{SECTION_COLOR_LABELS[value]}</p>
    </fieldset>
  );
}

function IconPicker({ label, value, onChange }: { label: string; value: FeatureIcon; onChange: (v: FeatureIcon) => void }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="text-sm font-medium">{label}</legend>
      <div className="mt-2 grid grid-cols-8 gap-1.5">
        {ICON_OPTIONS.map((icon) => (
          <label key={icon} className="cursor-pointer" title={icon}>
            <input type="radio" name={name} checked={value === icon} onChange={() => onChange(icon)} className="peer sr-only" />
            <span className="sr-only">{icon}</span>
            <span
              aria-hidden
              className="flex aspect-square items-center justify-center rounded-segment border border-line text-mute peer-checked:border-ink peer-checked:bg-ink peer-checked:text-paper peer-focus-visible:outline-2 peer-focus-visible:outline-focus hover:text-ink"
            >
              <FeatureIconGlyph icon={icon} className="size-4" />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ListField({
  field: f,
  value,
  ctx,
  path,
  onChange,
}: {
  field: Extract<FieldDef, { kind: "list" }>;
  value: Obj[];
  ctx: FieldContext;
  path: string;
  onChange: (value: unknown, coalesce?: string) => void;
}) {
  const [open, setOpen] = useState<number | null>(value.length ? 0 : null);
  const set = (next: Obj[], coalesce?: string) => onChange(next, coalesce);
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j]!, next[i]!];
    set(next);
    setOpen(j);
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="flex w-full items-center justify-between text-sm font-medium">
        {f.label}
        <span className="font-mono text-2xs text-mute">{value.length}/{f.max}</span>
      </legend>
      {f.hint ? <p className="-mt-1 text-xs text-mute">{f.hint}</p> : null}
      <ul className="mt-1 flex flex-col gap-1.5">
        {value.map((item, i) => {
          const title = String(item[f.titleKey] ?? "").trim() || `${f.itemLabel[0]!.toUpperCase()}${f.itemLabel.slice(1)} ${i + 1}`;
          const expanded = open === i;
          return (
            <li key={i} className={cx("rounded-row border bg-card", expanded ? "border-ink/30" : "border-line")}>
              <div className="flex items-center gap-1 ps-3 pe-1">
                <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : i)} className="min-w-0 flex-1 truncate py-2.5 text-start text-sm font-medium">
                  {title}
                </button>
                <IconButton size="sm" tone="ghost" label={`Move ${title} up`} icon={<ChevronUp aria-hidden />} disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton size="sm" tone="ghost" label={`Move ${title} down`} icon={<ChevronDown aria-hidden />} disabled={i === value.length - 1} onClick={() => move(i, 1)} />
                <IconButton
                  size="sm"
                  tone="ghost"
                  label={`Duplicate ${title}`}
                  icon={<Copy aria-hidden />}
                  disabled={value.length >= f.max}
                  onClick={() => {
                    const next = [...value];
                    next.splice(i + 1, 0, structuredClone(item));
                    set(next);
                    setOpen(i + 1);
                  }}
                />
                <IconButton
                  size="sm"
                  tone="ghost"
                  label={`Remove ${title}`}
                  icon={<Trash2 aria-hidden />}
                  onClick={() => {
                    set(value.filter((_, j) => j !== i));
                    setOpen(null);
                  }}
                />
              </div>
              {expanded ? (
                <div className="flex flex-col gap-4 border-t border-line px-3 pt-3 pb-4">
                  <Fields
                    fields={f.fields}
                    value={item}
                    ctx={ctx}
                    path={`${path}.${i}`}
                    onChange={(patch, coalesce) => set(value.map((it, j) => (j === i ? { ...it, ...patch } : it)), coalesce)}
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        disabled={value.length >= f.max}
        onClick={() => {
          set([...value, f.item()]);
          setOpen(value.length);
        }}
        className="flex h-10 items-center justify-center gap-1.5 rounded-row border border-dashed border-line text-sm font-medium text-mute hover:border-mute hover:text-ink disabled:opacity-40"
      >
        <Plus aria-hidden className="size-4" /> Add {f.itemLabel}
      </button>
    </fieldset>
  );
}
