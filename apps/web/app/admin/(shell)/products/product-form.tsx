"use client";

import {
  Button,
  ButtonLink,
  Card,
  CardDescription,
  CardTitle,
  Chip,
  Field,
  IconButton,
  PageHeader,
  Pill,
  Segmented,
  TextareaField,
  formatMoney,
  isSafeColor,
} from "@crackastore/ui";
import { ImagePlus, Plus, Trash2, X } from "lucide-react";
import { useActionState, useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { StripeArt } from "@/components/stripe-art";
import { deleteProduct, saveProduct, type SaveProductState } from "@/lib/catalog/actions";
import { marginPct, parseRupees, slugify } from "@/lib/catalog/product-input";
import type { Product, ProductImage } from "@/lib/data/types";

/** Not in Figma yet: built from the shared components in the brief's section order. */

type Color = { name: string; hex: string };

const rupees = (paisa: number | undefined) => (paisa === undefined ? "" : String(paisa / 100));

function ChipInput({ label, values, onChange, placeholder }: { label: string; values: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim();
    if (v && !values.includes(v)) onChange([...values, v]);
    setDraft("");
  };
  return (
    <div className="flex flex-col gap-2">
      <Field
        label={label}
        size="sm"
        value={draft}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add();
          }
        }}
        suffix={
          <button type="button" onClick={add} className="text-sm font-semibold text-green">
            Add
          </button>
        }
      />
      {values.length ? (
        <div className="flex flex-wrap gap-1.5">
          {values.map((v) => (
            <Chip key={v} onRemove={() => onChange(values.filter((x) => x !== v))} removeLabel={`Remove ${v}`}>
              {v}
            </Chip>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ProductForm({
  product,
  storeHost,
  headerMenu,
  inventory,
  aside,
  notice,
}: {
  product?: Product;
  storeHost: string;
  /** "⋯" actions next to Save (existing products). */
  headerMenu?: ReactNode;
  /** Replaces the stock input for existing products (adjust with a reason). */
  inventory?: ReactNode;
  /** Extra cards in the side column (recent orders, history). */
  aside?: ReactNode;
  notice?: string;
}) {
  const [state, action, pending] = useActionState<SaveProductState, FormData>(saveProduct.bind(null, product?.id ?? null), {});
  const e = state.errors ?? {};

  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(product));
  const [description, setDescription] = useState(product?.description ?? "");
  const [seoTitle, setSeoTitle] = useState(product?.seoTitle ?? "");
  const [seoDescription, setSeoDescription] = useState(product?.seoDescription ?? "");
  const [price, setPrice] = useState(rupees(product?.price));
  const [cost, setCost] = useState(rupees(product?.costPrice));
  const [status, setStatus] = useState<"draft" | "active">(product?.status ?? "draft");
  const [tags, setTags] = useState(product?.tags ?? []);
  const [sizes, setSizes] = useState(product?.sizes ?? []);
  const [colors, setColors] = useState<Color[]>(
    (product?.colors ?? []).filter((c) => c.name !== "Default").map((c) => ({ name: c.name, hex: c.hex })),
  );
  const [images, setImages] = useState<ProductImage[]>(product?.images ?? []);
  const [files, setFiles] = useState<File[]>([]);
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const margin = marginPct(parseRupees(price), parseRupees(cost));
  const finalSlug = slugTouched ? slug : slugify(name);
  const art = { base: colors[0]?.hex ?? "#2D6A6A", stripe: "#DAD7C8" };

  return (
    <form
      action={(fd) => {
        files.forEach((f) => fd.append("images", f));
        return action(fd);
      }}
      className="flex flex-col gap-6"
    >
      <PageHeader
        eyebrow={product ? `Catalog · ${product.sku}` : "Catalog · New product"}
        title={product ? product.name : "Add product"}
        actions={
          <>
            {headerMenu}
            <ButtonLink href="/admin/products" variant="secondary">
              {product ? "Back" : "Cancel"}
            </ButtonLink>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : product ? "Save changes" : "Save product"}
            </Button>
          </>
        }
      />
      {notice && !e.form ? (
        <p role="status" className="rounded-row bg-green-soft px-4 py-3 text-sm text-green">
          {notice}
        </p>
      ) : null}
      {e.form ? (
        <p role="alert" className="rounded-row bg-red-wash px-4 py-3 text-sm text-red">
          {e.form}
        </p>
      ) : null}

      <input type="hidden" name="status" value={status} />
      <input type="hidden" name="tags" value={tags.join("|")} />
      <input type="hidden" name="sizes" value={sizes.join("|")} />
      <input type="hidden" name="colors" value={colors.map((c) => `${c.name} ${c.hex}`).join("|")} />
      <input type="hidden" name="keepImages" value={JSON.stringify(images)} />
      <input type="hidden" name="slug" value={finalSlug} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-4">
            <CardTitle>Basics</CardTitle>
            <Field label="Name" name="name" required value={name} error={e.name} onChange={(ev) => setName(ev.target.value)} />
            <TextareaField
              label="Description"
              name="description"
              rows={5}
              value={description}
              hint="What it’s made of, how it fits, how to care for it."
              onChange={(ev) => setDescription(ev.target.value)}
            />
          </Card>

          <Card className="flex flex-col gap-4">
            <div>
              <CardTitle>Media</CardTitle>
              <CardDescription>Resized to WebP at three sizes on upload. Up to 10 images, 8 MB each.</CardDescription>
            </div>
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
              {images.map((img) => (
                <li key={img.key} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element -- merchant images are pre-sized; no optimizer */}
                  <img src={`/media/${img.key}-400.webp`} alt={img.alt} className="aspect-square w-full rounded-input object-cover" />
                  <IconButton label="Remove image" size="sm" className="absolute end-1 top-1" icon={<X aria-hidden />} onClick={() => setImages(images.filter((i) => i.key !== img.key))} />
                </li>
              ))}
              {previews.map((src, i) => (
                <li key={src} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local preview before upload */}
                  <img src={src} alt="" className="aspect-square w-full rounded-input object-cover opacity-80" />
                  <IconButton label="Remove image" size="sm" className="absolute end-1 top-1" icon={<X aria-hidden />} onClick={() => setFiles(files.filter((_, j) => j !== i))} />
                </li>
              ))}
              <li>
                <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-input border border-dashed border-line text-xs text-mute hover:border-mute hover:text-ink has-focus-visible:outline-2 has-focus-visible:outline-focus">
                  <ImagePlus aria-hidden className="size-5" />
                  Add
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    multiple
                    className="sr-only"
                    onChange={(ev) => setFiles([...files, ...Array.from(ev.target.files ?? [])].slice(0, 10 - images.length))}
                  />
                </label>
              </li>
            </ul>
          </Card>

          <Card className="flex flex-col gap-4">
            <CardTitle>Pricing</CardTitle>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Price" name="price" inputMode="decimal" prefix="Rs" mono required value={price} error={e.price} onChange={(ev) => setPrice(ev.target.value)} />
              <Field label="Compare-at price" name="compareAtPrice" inputMode="decimal" prefix="Rs" mono defaultValue={rupees(product?.compareAtPrice)} error={e.compareAtPrice} hint="Shown struck through." />
              <Field label="Cost per item" name="costPrice" inputMode="decimal" prefix="Rs" mono value={cost} error={e.costPrice} onChange={(ev) => setCost(ev.target.value)} hint="Customers never see this." />
            </div>
            <p className="text-sm text-mute" aria-live="polite">
              {margin === null ? "Add a cost to see your margin." : (
                <>
                  Margin <span className="font-mono font-semibold text-ink">{margin}%</span> ·
                  profit <span className="font-mono text-ink">{formatMoney((parseRupees(price) ?? 0) - (parseRupees(cost) ?? 0))}</span> per sale
                </>
              )}
            </p>
          </Card>

          <Card className="flex flex-col gap-4">
            <CardTitle>Inventory</CardTitle>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="SKU" name="sku" mono required defaultValue={product?.sku} error={e.sku} />
              <Field label="Barcode (optional)" name="barcode" mono defaultValue={product?.barcode} error={e.barcode} hint="EAN/UPC on the packaging." />
              <Field label="Low stock at" name="lowStockAt" inputMode="numeric" mono defaultValue={String(product?.lowStockAt ?? 10)} error={e.lowStockAt} hint="Highlighted in red at or below this." />
            </div>
            {inventory ?? (
              <Field
                label="Opening stock"
                name="stock"
                inputMode="numeric"
                mono
                className="sm:max-w-60"
                defaultValue="0"
                error={e.stock}
                hint="How many you have now. Later changes are logged with a reason."
              />
            )}
          </Card>

          <Card className="flex flex-col gap-4">
            <div>
              <CardTitle>Variants</CardTitle>
              <CardDescription>Colours and sizes customers pick from.</CardDescription>
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium">Colours</legend>
              <ul className="mt-2 flex flex-col gap-2">
                {colors.map((c, i) => (
                  <li key={i} className="flex items-end gap-2">
                    <input
                      type="color"
                      aria-label={`${c.name || "Colour"} swatch`}
                      value={isSafeColor(c.hex) ? c.hex : "#2D6A6A"}
                      onChange={(ev) => setColors(colors.map((x, j) => (j === i ? { ...x, hex: ev.target.value.toUpperCase() } : x)))}
                      className="mb-0.5 size-9 shrink-0 cursor-pointer rounded-full border border-line"
                    />
                    <Field className="flex-1" label="Colour name" hideLabel size="sm" value={c.name} placeholder="e.g. Teal" onChange={(ev) => setColors(colors.map((x, j) => (j === i ? { ...x, name: ev.target.value } : x)))} />
                    <IconButton label={`Remove ${c.name || "colour"}`} tone="ghost" size="sm" icon={<Trash2 aria-hidden />} onClick={() => setColors(colors.filter((_, j) => j !== i))} />
                  </li>
                ))}
              </ul>
              <Button variant="secondary" size="sm" className="self-start" icon={<Plus aria-hidden />} onClick={() => setColors([...colors, { name: "", hex: "#2D6A6A" }])}>
                Add colour
              </Button>
            </fieldset>
            <ChipInput label="Sizes" values={sizes} onChange={setSizes} placeholder="e.g. Regular, then Enter" />
            {colors.length || sizes.length ? (
              <p className="text-xs text-mute">{Math.max(1, colors.length) * Math.max(1, sizes.length)} variants</p>
            ) : null}
          </Card>

          <Card className="flex flex-col gap-3">
            <CardTitle>Search preview</CardTitle>
            <Field
              label="URL"
              mono
              size="sm"
              prefix={<span className="font-mono text-xs">{storeHost}/products/</span>}
              value={finalSlug}
              error={e.slug}
              onChange={(ev) => {
                setSlugTouched(true);
                setSlug(slugify(ev.target.value));
              }}
            />
            <Field
              label="Search title"
              name="seoTitle"
              size="sm"
              maxLength={70}
              value={seoTitle}
              placeholder={name || "Defaults to the product name"}
              error={e.seoTitle}
              hint={`${seoTitle.length}/70`}
              onChange={(ev) => setSeoTitle(ev.target.value)}
            />
            <TextareaField
              label="Search description"
              name="seoDescription"
              rows={2}
              maxLength={160}
              value={seoDescription}
              placeholder="Defaults to the start of the description"
              error={e.seoDescription}
              hint={`${seoDescription.length}/160`}
              onChange={(ev) => setSeoDescription(ev.target.value)}
            />
            <div className="rounded-row bg-paper p-4">
              <p className="font-mono text-xs text-green">
                {storeHost} › products › {finalSlug || "…"}
              </p>
              <p className="mt-1 text-lg text-blue">{seoTitle || name || "Product name"}</p>
              <p className="mt-1 line-clamp-2 text-sm text-mute">{seoDescription || description || "Your description appears here in search results."}</p>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-3">
            <CardTitle>Status</CardTitle>
            <Segmented<"draft" | "active">
              aria-label="Status"
              variant="light"
              fullWidth
              value={status}
              onValueChange={setStatus}
              options={[
                { value: "draft", label: "Draft" },
                { value: "active", label: "Active" },
              ]}
            />
            <p className="text-xs text-mute">{status === "active" ? "Visible on your store." : "Hidden until you make it active."}</p>
          </Card>

          <Card className="flex flex-col gap-4">
            <CardTitle>Organisation</CardTitle>
            <Field label="Collection" name="collection" defaultValue={product?.collection} placeholder="e.g. Shawls" />
            <ChipInput label="Tags" values={tags} onChange={setTags} placeholder="e.g. winter" />
          </Card>

          <Card className="flex flex-col gap-4">
            <CardTitle>Delivery</CardTitle>
            <Field
              label="Weight"
              name="weightGrams"
              mono
              defaultValue={product ? `${product.weightGrams / 1000} kg` : "0.5 kg"}
              error={e.weightGrams}
              hint="Couriers price by weight. Use kg or g."
            />
          </Card>

          <Card padding="md" className="flex items-center gap-3">
            <StripeArt art={art} stripes={4} className="size-14 shrink-0 rounded-input" />
            <div className="min-w-0">
              <p className="truncate font-semibold">{name || "Product name"}</p>
              <p className="font-mono text-sm text-mute">{price ? formatMoney(parseRupees(price) || 0) : "Rs —"}</p>
            </div>
            <Pill tone={status === "active" ? "green" : "neutral"} className="ms-auto">
              {status === "active" ? "Active" : "Draft"}
            </Pill>
          </Card>

          {aside}
          {product ? <DeleteProduct id={product.id} name={product.name} /> : null}
        </div>
      </div>
    </form>
  );
}

/** Two-step delete: no browser dialog, and keyboard friendly. */
function DeleteProduct({ id, name }: { id: string; name: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  if (!confirming) {
    return (
      <Button variant="secondary" className="self-start" icon={<Trash2 aria-hidden />} onClick={() => setConfirming(true)}>
        Delete product
      </Button>
    );
  }
  return (
    <Card variant="danger" padding="md" className="flex flex-col gap-3">
      <p className="text-sm">
        Delete <strong>{name}</strong>? Past orders keep their copy of it. This can’t be undone.
      </p>
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={pending}
          onClick={async () => {
            setPending(true);
            await deleteProduct(id);
          }}
        >
          {pending ? "Deleting…" : "Yes, delete"}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setConfirming(false)}>
          Keep it
        </Button>
      </div>
    </Card>
  );
}
