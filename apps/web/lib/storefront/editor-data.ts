import "server-only";

import { prisma } from "@crackastore/db";
import { parseDesign, parseTheme, type StoreLook } from "./design";

/** For the editor loader: the draft look if one is pending, and the published one. */
export async function readEditorLook(tenantId: string, fallbackTheme: StoreLook["theme"]) {
  const row = await prisma().tenant.findUnique({ where: { id: tenantId }, select: { theme: true, design: true, draftLook: true } });
  const published: StoreLook = { theme: parseTheme(row?.theme, fallbackTheme), design: parseDesign(row?.design) };
  const pending = row?.draftLook && typeof row.draftLook === "object" ? (row.draftLook as Record<string, unknown>) : null;
  const draft: StoreLook = pending ? { theme: parseTheme(pending.theme, published.theme), design: parseDesign(pending.design) } : published;
  return { draft, published };
}
