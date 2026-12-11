/** One address, one store: enforced by the database, not just the form check. */
import { createPrisma, Prisma } from "@crackastore/db";
import { afterAll, describe, expect, it } from "vitest";

const owner = createPrisma(process.env.MIGRATE_DATABASE_URL!);
const theme = { primary: "#111111", background: "#FFFFFF", accent: "#222222", secondary: "#333333", onPrimary: "#FFFFFF" };
const s = Date.now().toString(36);
const created: string[] = [];

const make = (slug: string, host = `${slug}.crackastore.com`) =>
  owner.tenant.create({ data: { slug, name: slug, brand: slug, theme, domains: { create: { host, kind: "platform", status: "live" } } } });

afterAll(async () => {
  await owner.tenant.deleteMany({ where: { id: { in: created } } });
  await owner.$disconnect();
});

describe("store address uniqueness", () => {
  it("lets exactly one of two simultaneous creates win the same slug", async () => {
    const slug = `race-${s}`;
    const results = await Promise.allSettled([make(slug), make(slug)]);
    const won = results.filter((r) => r.status === "fulfilled");
    const lost = results.filter((r) => r.status === "rejected");
    for (const r of won) created.push((r as PromiseFulfilledResult<{ id: string }>).value.id);
    expect(won).toHaveLength(1);
    expect(lost).toHaveLength(1);
    const err = (lost[0] as PromiseRejectedResult).reason;
    expect(err instanceof Prisma.PrismaClientKnownRequestError && err.code).toBe("P2002");
  });

  it("refuses a host another store already has", async () => {
    const t = await make(`host-a-${s}`);
    created.push(t.id);
    await expect(make(`host-b-${s}`, `host-a-${s}.crackastore.com`)).rejects.toMatchObject({ code: "P2002" });
  });

  it("refuses uppercase slugs and hosts, so case can't create a twin", async () => {
    await expect(make(`Case-${s}`, `case-${s}.crackastore.com`)).rejects.toThrow(/tenants_slug_lowercase/);
    await expect(make(`case2-${s}`, `Case2-${s}.crackastore.com`)).rejects.toThrow(/domains_host_lowercase/);
  });
});
