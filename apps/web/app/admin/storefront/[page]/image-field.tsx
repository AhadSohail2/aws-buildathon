"use client";

import { Button, Field, cx } from "@crackastore/ui";
import { Crop, ImageIcon, Loader2, RotateCcw, Trash2, Upload } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { uploadEditorImage } from "@/lib/admin/editor-actions";
import type { ImageRef } from "@/lib/storefront/blocks";

const MAX_BYTES = 8 * 1024 * 1024;

/** Transparent images (logos, icons) sit on a checkerboard so their edges show. */
const CHECKER: CSSProperties = {
  backgroundImage: "repeating-conic-gradient(#e8e4dc 0% 25%, #fffcf5 0% 50%)",
  backgroundSize: "12px 12px",
};

/**
 * Upload, replace or remove an image, with alt text for screen readers.
 * Section images can also be cropped: pick the point that stays in view and
 * zoom in. Logos and icons are shown whole on a checkerboard instead.
 */
export function ImageField({
  label,
  hint,
  value,
  onChange,
  compact,
  kind = "photo",
}: {
  label: string;
  hint?: string;
  value: ImageRef | null;
  onChange: (image: ImageRef | null) => void;
  compact?: boolean;
  /** "photo" can be cropped; "logo" and "icon" are shown whole, without alt text for icons. */
  kind?: "photo" | "logo" | "icon";
}) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [dragging, setDragging] = useState(false);
  const [cropping, setCropping] = useState(false);
  const whole = kind !== "photo";
  // An upload finishes later: report it through the latest onChange, so edits
  // made while it ran (other fields, sliders) are not rolled back.
  const latestOnChange = useRef(onChange);
  useEffect(() => {
    latestOnChange.current = onChange;
  });

  const upload = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/")) return setError("That isn’t an image. Use JPG, PNG, WebP or AVIF.");
    if (file.size > MAX_BYTES) return setError("Images must be 8 MB or smaller.");
    const form = new FormData();
    form.set("file", file);
    form.set("alt", value?.alt ?? "");
    start(async () => {
      try {
        const res = await uploadEditorImage(form);
        if (!res.ok) return setError(res.error);
        if (kind === "icon" && Math.abs(res.image.width - res.image.height) > Math.max(res.image.width, res.image.height) * 0.1) {
          setError("Tip: a square image works best as an icon; this one will be fitted inside a square.");
        }
        latestOnChange.current(res.image);
      } catch {
        setError("Upload failed. Check your connection and try again.");
      }
    });
  };

  const cropped = Boolean(value?.focus || (value?.zoom && value.zoom > 100));

  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-label`} className="text-sm font-medium">{label}</span>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          upload(e.dataTransfer.files[0]);
        }}
        className={cx(
          "flex items-center gap-3 rounded-row border border-dashed p-2.5 transition-colors",
          dragging ? "border-gold bg-gold-wash" : "border-line",
        )}
      >
        <span
          className={cx("flex shrink-0 items-center justify-center overflow-hidden rounded-segment bg-paper", compact ? "size-12" : "size-16")}
          style={value && whole ? CHECKER : undefined}
        >
          {pending ? (
            <Loader2 aria-hidden className="size-5 animate-spin text-mute" />
          ) : value ? (
            // eslint-disable-next-line @next/next/no-img-element -- pre-sized upload
            <img
              src={`/media/${value.key}-400.webp`}
              alt=""
              className={cx("size-full", whole ? "object-contain p-1" : "object-cover")}
              style={whole ? undefined : cropStyle(value)}
            />
          ) : (
            <ImageIcon aria-hidden className="size-5 text-mute" />
          )}
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" icon={<Upload aria-hidden />} disabled={pending} onClick={() => input.current?.click()} aria-describedby={`${id}-label`}>
            {pending ? "Uploading…" : value ? "Replace" : "Upload"}
          </Button>
          {value ? (
            <Button size="sm" variant="secondary" icon={<Trash2 aria-hidden />} disabled={pending} onClick={() => onChange(null)} aria-label={`Remove ${label.toLowerCase()}`}>
              Remove
            </Button>
          ) : null}
          {!value && !compact ? <span className="text-xs text-mute">or drop a file here</span> : null}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {error ? <p role="alert" className="text-xs text-red">{error}</p> : hint ? <p className="text-xs text-mute">{hint}</p> : null}
      {value && !whole ? (
        <>
          <button
            type="button"
            aria-expanded={cropping}
            onClick={() => setCropping((c) => !c)}
            className="flex items-center gap-1.5 self-start rounded-segment py-1 text-xs font-semibold text-ink hover:underline"
          >
            <Crop aria-hidden className="size-3.5" />
            {cropping ? "Done cropping" : cropped ? "Adjust crop" : "Crop and focus"}
          </button>
          {cropping ? <CropEditor image={value} onChange={onChange} /> : null}
        </>
      ) : null}
      {value && kind !== "icon" ? (
        <Field
          label="Alt text"
          size="sm"
          value={value.alt}
          maxLength={120}
          placeholder={kind === "logo" ? "Your store name" : "Describe the photo for screen readers"}
          onChange={(e) => onChange({ ...value, alt: e.target.value })}
        />
      ) : null}
    </div>
  );
}

/** How a cropped image fills a frame: the same maths as StoreImage on the storefront. */
function cropStyle(image: ImageRef): CSSProperties {
  const position = image.focus ? `${image.focus.x}% ${image.focus.y}%` : "50% 50%";
  const zoom = image.zoom && image.zoom > 100 ? image.zoom / 100 : 1;
  return { objectPosition: position, transform: zoom > 1 ? `scale(${zoom})` : undefined, transformOrigin: position };
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/**
 * Focus point and zoom. Click or drag on the photo (or use the arrow keys)
 * to choose what stays in view when a section crops the image; the two
 * previews show a square and a wide frame.
 */
function CropEditor({ image, onChange }: { image: ImageRef; onChange: (image: ImageRef) => void }) {
  const area = useRef<HTMLDivElement>(null);
  const zoomId = useId();
  const focus = image.focus ?? { x: 50, y: 50 };
  const zoom = image.zoom ?? 100;

  const set = (patch: { focus?: { x: number; y: number }; zoom?: number }) => {
    const next: ImageRef = { ...image, ...patch };
    if (next.focus && next.focus.x === 50 && next.focus.y === 50) delete next.focus;
    if (next.zoom !== undefined && next.zoom <= 100) delete next.zoom;
    onChange(next);
  };
  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = area.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return;
    set({ focus: { x: clamp(((e.clientX - r.left) / r.width) * 100), y: clamp(((e.clientY - r.top) / r.height) * 100) } });
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    set({ focus: { x: clamp(focus.x + m[0]), y: clamp(focus.y + m[1]) } });
  };

  return (
    <div className="flex flex-col gap-3 rounded-row border border-line bg-paper p-3">
      <div
        ref={area}
        role="slider"
        tabIndex={0}
        aria-label="Focus point"
        aria-valuetext={`${focus.x}% from the left, ${focus.y}% from the top`}
        aria-valuenow={focus.x}
        aria-valuemin={0}
        aria-valuemax={100}
        onKeyDown={onKey}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fromPointer(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(e);
        }}
        className="relative mx-auto max-h-56 cursor-crosshair touch-none overflow-hidden rounded-segment select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        style={{ aspectRatio: `${image.width} / ${image.height}`, width: image.width >= image.height ? "100%" : `${(224 * image.width) / image.height}px` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized upload */}
        <img src={`/media/${image.key}-800.webp`} alt="" draggable={false} className="pointer-events-none size-full object-cover" />
        <span
          aria-hidden
          className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#fff] bg-[#000]/25 shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
          style={{ left: `${focus.x}%`, top: `${focus.y}%` }}
        />
      </div>
      <p className="text-2xs text-mute">Click the part that must always show. Arrow keys nudge it.</p>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor={zoomId} className="text-sm font-medium">Zoom</label>
          <span className="font-mono text-xs text-mute">{zoom}%</span>
        </div>
        <input id={zoomId} type="range" min={100} max={300} step={5} value={zoom} onChange={(e) => set({ zoom: Number(e.target.value) })} className="w-full accent-ink" />
      </div>

      <div className="flex items-end gap-2" aria-hidden>
        {[
          { label: "Square", ratio: "1 / 1", w: "w-14" },
          { label: "Wide", ratio: "16 / 9", w: "w-24" },
        ].map((p) => (
          <div key={p.label} className="flex flex-col items-center gap-1">
            <span className={cx("block overflow-hidden rounded-segment bg-line", p.w)} style={{ aspectRatio: p.ratio }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized upload */}
              <img src={`/media/${image.key}-400.webp`} alt="" className="size-full object-cover" style={cropStyle(image)} />
            </span>
            <span className="text-2xs text-mute">{p.label}</span>
          </div>
        ))}
        <Button
          size="sm"
          variant="secondary"
          className="ms-auto"
          icon={<RotateCcw aria-hidden />}
          disabled={!image.focus && !image.zoom}
          onClick={() => set({ focus: { x: 50, y: 50 }, zoom: 100 })}
        >
          Reset
        </Button>
      </div>
    </div>
  );
}
