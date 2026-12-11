"use client";

import { Button, ButtonLink, Card, CardTitle, Field, PageHeader, Segmented, TextareaField, Toggle, storeThemeStyle, type StoreTheme } from "@crackastore/ui";
import { Bold, Heading2, Italic, Link2, List, Paintbrush, Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { RichText } from "@/components/storefront/rich-text";
import { slugify } from "@/lib/catalog/product-input";
import { deletePage, savePage, type PageFormState } from "@/lib/admin/page-actions";
import type { ContentPage } from "@/lib/data/types";
import { plainText } from "@/lib/storefront/richtext";

/** Not in Figma yet: title, rich text, URL, visibility, menu placement, search preview. */
export function PageForm({ page, storeHost, theme }: { page?: ContentPage; storeHost: string; theme: StoreTheme }) {
  const [state, action, pending] = useActionState<PageFormState, FormData>(savePage.bind(null, page?.id ?? null), {});
  const e = state.errors ?? {};
  const [title, setTitle] = useState(page?.title ?? "");
  const [slug, setSlug] = useState(page?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(page));
  const [body, setBody] = useState(page?.body ?? "");
  const [visible, setVisible] = useState(page?.visible ?? true);
  const [menu, setMenu] = useState<"none" | "header" | "footer">(page?.menu ?? "footer");
  const [seo, setSeo] = useState(page?.seoDescription ?? "");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const finalSlug = slugTouched ? slug : slugify(title);

  /** Wrap the selection (or insert a template) in the textarea. */
  const format = (before: string, after = "", placeholder = "text") => {
    const el = document.getElementById("page-body") as HTMLTextAreaElement | null;
    if (!el) return;
    const { selectionStart: s, selectionEnd: en } = el;
    const selected = body.slice(s, en) || placeholder;
    const next = body.slice(0, s) + before + selected + after + body.slice(en);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + before.length, s + before.length + selected.length);
    });
  };

  const tools = [
    { label: "Heading", icon: <Heading2 aria-hidden />, run: () => format("\n## ", "\n", "Heading") },
    { label: "Bold", icon: <Bold aria-hidden />, run: () => format("**", "**") },
    { label: "Italic", icon: <Italic aria-hidden />, run: () => format("*", "*") },
    { label: "Bulleted list", icon: <List aria-hidden />, run: () => format("\n- ", "\n", "Item") },
    { label: "Link", icon: <Link2 aria-hidden />, run: () => format("[", "](/collections/all)", "label") },
  ];

  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="slug" value={finalSlug} />
      <input type="hidden" name="menu" value={menu} />
      {visible ? <input type="hidden" name="visible" value="on" /> : null}

      <PageHeader
        eyebrow={page ? "Storefront · Page" : "Storefront · New page"}
        title={page ? page.title : "Add page"}
        actions={
          <>
            <ButtonLink href="/admin/storefront" variant="secondary">
              Cancel
            </ButtonLink>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save page"}
            </Button>
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-4">
            <Field label="Title" name="title" required value={title} error={e.title} onChange={(ev) => setTitle(ev.target.value)} placeholder="e.g. Returns and exchanges" />
            {page?.customized ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-row bg-paper px-4 py-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Built with sections</p>
                  <p className="text-sm text-mute">This page’s content is edited in the storefront editor. Settings here still apply.</p>
                </div>
                <ButtonLink href={`/admin/storefront/${page.slug}`} icon={<Paintbrush aria-hidden />}>
                  Open editor
                </ButtonLink>
              </div>
            ) : (
            <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1" role="toolbar" aria-label="Formatting">
                {tools.map((t) => (
                  <button
                    key={t.label}
                    type="button"
                    aria-label={t.label}
                    title={t.label}
                    onClick={t.run}
                    disabled={tab === "preview"}
                    className="inline-flex size-8 items-center justify-center rounded-segment text-mute hover:bg-paper hover:text-ink disabled:opacity-40 [&_svg]:size-4"
                  >
                    {t.icon}
                  </button>
                ))}
              </div>
              <Segmented
                aria-label="Editor mode"
                variant="light"
                size="sm"
                value={tab}
                onValueChange={(v) => setTab(v as "write" | "preview")}
                options={[
                  { value: "write", label: "Write" },
                  { value: "preview", label: "Preview" },
                ]}
              />
            </div>
            {tab === "write" ? (
              <TextareaField
                label="Content"
                hideLabel
                id="page-body"
                name="body"
                rows={16}
                value={body}
                error={e.body}
                onChange={(ev) => setBody(ev.target.value)}
                hint="## heading, **bold**, *italic*, - list, [link](/path). HTML isn’t allowed."
              />
            ) : (
              <>
                <input type="hidden" name="body" value={body} />
                <div className="min-h-64 rounded-input border border-line bg-store-bg p-5" style={storeThemeStyle(theme)}>
                  {body.trim() ? <RichText source={body} /> : <p className="text-sm text-mute">Nothing to preview yet.</p>}
                </div>
              </>
            )}
            {page ? (
              <p className="text-xs text-mute">
                Want images, FAQs or banners on this page?{" "}
                <a href={`/admin/storefront/${page.slug}`} className="font-medium text-green hover:underline">Customize it with sections</a>.
              </p>
            ) : null}
            </>
            )}
          </Card>

          <Card className="flex flex-col gap-3">
            <CardTitle>Search preview</CardTitle>
            <Field
              label="URL"
              mono
              size="sm"
              prefix={<span className="font-mono text-xs">{storeHost}/pages/</span>}
              value={finalSlug}
              error={e.slug}
              onChange={(ev) => {
                setSlugTouched(true);
                setSlug(slugify(ev.target.value));
              }}
            />
            <TextareaField
              label="Search description"
              name="seoDescription"
              rows={2}
              maxLength={160}
              value={seo}
              onChange={(ev) => setSeo(ev.target.value)}
              hint={`${seo.length}/160 · leave empty to use the start of the page`}
            />
            <div className="rounded-row bg-paper p-4">
              <p className="font-mono text-xs text-green">
                {storeHost} › pages › {finalSlug || "…"}
              </p>
              <p className="mt-1 text-lg text-blue">{title || "Page title"}</p>
              <p className="mt-1 line-clamp-2 text-sm text-mute">{seo || plainText(body) || "Your page summary appears here."}</p>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-3">
            <CardTitle>Visibility</CardTitle>
            <Toggle label="Show this page on my store" checked={visible} onCheckedChange={setVisible} />
          </Card>
          <Card className="flex flex-col gap-3">
            <CardTitle>Menu</CardTitle>
            <Segmented<"none" | "header" | "footer">
              aria-label="Menu placement"
              variant="light"
              fullWidth
              value={menu}
              onValueChange={setMenu}
              options={[
                { value: "header", label: "Header" },
                { value: "footer", label: "Footer" },
                { value: "none", label: "None" },
              ]}
            />
            <p className="text-xs text-mute">Footer suits policies; header suits size guides and your story.</p>
          </Card>
          {page ? (
            confirmDelete ? (
              <Card variant="danger" padding="md" className="flex flex-col gap-3">
                <p className="text-sm">Delete this page? Links to it will stop working.</p>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => deletePage(page.id)}>
                    Yes, delete
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setConfirmDelete(false)}>
                    Keep it
                  </Button>
                </div>
              </Card>
            ) : (
              <Button variant="secondary" className="self-start" icon={<Trash2 aria-hidden />} onClick={() => setConfirmDelete(true)}>
                Delete page
              </Button>
            )
          ) : null}
        </div>
      </div>
    </form>
  );
}
