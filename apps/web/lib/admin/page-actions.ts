"use server";

import { Prisma, withTenant } from "@crackastore/db";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { slugify } from "../catalog/product-input";
import { toJson } from "../data/json";
import { getAdminContext } from "../data/tenant";
import { tags } from "../storefront/data";
import type { Block } from "../storefront/blocks";
import { TEMPLATE_SLUGS } from "../storefront/schema";
import { forPage, parseBlocks, readBlocks } from "../storefront/validate";

const RESERVED = new Set([
  "home", "cart", "checkout", "orders", "products", "collections", "pages", "search", "account",
  TEMPLATE_SLUGS.product, TEMPLATE_SLUGS.collection,
]);

export interface PageFormState {
  errors?: Partial<Record<"title" | "slug" | "body" | "form", string>>;
}

/** Create or update a content page. Content pages go live on save. */
export async function savePage(id: string | null, _prev: PageFormState, form: FormData): Promise<PageFormState> {
  const { tenant } = await getAdminContext();
  const title = String(form.get("title") ?? "").trim();
  const body = String(form.get("body") ?? "");
  const slug = slugify(String(form.get("slug") ?? "") || title);
  const menu = String(form.get("menu") ?? "none");
  const errors: NonNullable<PageFormState["errors"]> = {};
  if (title.length < 2 || title.length > 120) errors.title = "Give the page a title (2–120 characters).";
  if (!slug) errors.slug = "Add a URL for this page.";
  else if (RESERVED.has(slug)) errors.slug = "That URL is used by the store. Try another.";
  if (body.length > 20_000) errors.body = "Keep pages under 20,000 characters.";
  if (Object.keys(errors).length) return { errors };

  const settings = {
    title, slug, kind: "content",
    visible: form.get("visible") === "on",
    menu: ["header", "footer"].includes(menu) ? menu : "none",
    seoDescription: String(form.get("seoDescription") ?? "").trim().slice(0, 160),
  };
  /** The simple form edits the page's text section and publishes it straight away. */
  const withBody = (blocks: Block[]) => {
    const text = blocks.find((b) => b.type === "richtext");
    if (!text) return [...blocks, ...parseBlocks([{ id: "content", type: "richtext", visible: true, title: "", body }])];
    return blocks.map((b) => (b === text ? { ...b, body: body.slice(0, 20_000) } : b));
  };
  try {
    await withTenant(tenant.id, async (tx) => {
      if (id) {
        const current = await tx.storePage.findFirst({ where: { id, kind: "content" } });
        if (!current) throw new Error("Page not found");
        const draft = forPage("content", readBlocks(current.blocks));
        // Built with sections in the editor: the form only changes settings, never the sections.
        const customized = draft.length > 1 || (draft.length === 1 && draft[0]!.type !== "richtext");
        const now = new Date();
        const sections = customized
          ? {}
          : (() => {
              const next = toJson(withBody(draft));
              return { blocks: next, publishedBlocks: next, publishedAt: now, savedAt: now };
            })();
        await tx.storePage.update({ where: { id }, data: { ...settings, ...sections } });
      } else {
        const blocks = toJson(withBody([]));
        await tx.storePage.create({ data: { ...settings, tenantId: tenant.id, blocks, publishedBlocks: blocks, publishedAt: new Date(), savedAt: new Date() } });
      }
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { errors: { slug: "Another page already uses this URL." } };
    throw e;
  }
  updateTag(tags.pages(tenant.id));
  redirect("/admin/storefront");
}

export async function deletePage(id: string): Promise<void> {
  const { tenant } = await getAdminContext();
  await withTenant(tenant.id, (tx) => tx.storePage.deleteMany({ where: { id, kind: "content" } }));
  updateTag(tags.pages(tenant.id));
  redirect("/admin/storefront");
}
