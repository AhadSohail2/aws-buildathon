/** Vercel and Hostinger calls, with fetch mocked (nothing leaves the machine). */
import { afterEach, describe, expect, it, vi } from "vitest";
import { addTxtRecord, deleteCname, upsertCname } from "./hostinger";
import { labelFor, provisioningEnabled, setUpSubdomain, VerificationPending, type ProvisionProviders } from "./provision";
import { isWaitingNote, WAITING } from "./status";
import { addProjectDomain, DomainTakenError, recommendedCname, vercelConfig, verifyProjectDomain } from "./vercel";

const vercel = { token: "v-token", projectId: "prj_1", teamId: "team_1" };
const hostinger = { token: "h-token" };

type Call = { method: string; url: string; body?: unknown; auth?: string };
function mockFetch(responses: Array<{ status: number; body?: unknown }>) {
  const calls: Call[] = [];
  const queue = [...responses];
  vi.stubGlobal("fetch", vi.fn(async (url: string | URL, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ method: init?.method ?? "GET", url: String(url), body: init?.body ? JSON.parse(String(init.body)) : undefined, auth: headers.authorization });
    const next = queue.shift() ?? { status: 500 };
    return new Response(next.body === undefined ? null : JSON.stringify(next.body), { status: next.status });
  }));
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("vercel", () => {
  it("reads config only when token and project are set", () => {
    expect(vercelConfig({ VERCEL_API_TOKEN: "t" })).toBeNull();
    expect(vercelConfig({ VERCEL_API_TOKEN: "t", VERCEL_PROJECT_ID: "p" })).toEqual({ token: "t", projectId: "p", teamId: undefined });
  });

  it("adds the domain to the project with the team id and bearer token", async () => {
    const calls = mockFetch([{ status: 200, body: { name: "shop.crackastore.com", verified: true } }]);
    await addProjectDomain(vercel, "shop.crackastore.com");
    expect(calls[0]).toMatchObject({ method: "POST", body: { name: "shop.crackastore.com" }, auth: "Bearer v-token" });
    expect(calls[0]!.url).toBe("https://api.vercel.com/v10/projects/prj_1/domains?teamId=team_1");
  });

  it("treats 409 as success when the domain is already on this project", async () => {
    const calls = mockFetch([{ status: 409 }, { status: 200, body: { name: "shop.crackastore.com" } }]);
    await addProjectDomain(vercel, "shop.crackastore.com");
    expect(calls[1]!.url).toContain("/v9/projects/prj_1/domains/shop.crackastore.com");
  });

  it("throws DomainTakenError when another project has the domain", async () => {
    mockFetch([{ status: 409 }, { status: 404 }]);
    await expect(addProjectDomain(vercel, "shop.crackastore.com")).rejects.toBeInstanceOf(DomainTakenError);
  });

  it("surfaces Vercel's error message", async () => {
    mockFetch([{ status: 403, body: { error: { code: "forbidden", message: "You don't have access" } } }]);
    await expect(addProjectDomain(vercel, "shop.crackastore.com")).rejects.toThrow("You don't have access");
  });

  it("returns the TXT challenge when the domain is not verified yet", async () => {
    const challenge = { type: "TXT", domain: "_vercel.crackastore.com", value: "vc-domain-verify=shop.crackastore.com,abc", reason: "pending_domain_verification" };
    mockFetch([{ status: 200, body: { verified: "false", verification: [challenge] } }]);
    expect(await addProjectDomain(vercel, "shop.crackastore.com")).toEqual({ verified: false, verification: [challenge] });
  });

  it("reads the verification state of a domain already on this project (409)", async () => {
    mockFetch([{ status: 409 }, { status: 200, body: { verified: true } }]);
    expect(await addProjectDomain(vercel, "shop.crackastore.com")).toEqual({ verified: true, verification: [] });
  });

  it("verify: true when verified, false while the TXT record is not visible", async () => {
    let calls = mockFetch([{ status: 200, body: { verified: true } }]);
    expect(await verifyProjectDomain(vercel, "shop.crackastore.com")).toBe(true);
    expect(calls[0]).toMatchObject({ method: "POST" });
    expect(calls[0]!.url).toBe("https://api.vercel.com/v9/projects/prj_1/domains/shop.crackastore.com/verify?teamId=team_1");
    calls = mockFetch([{ status: 400, body: { error: { code: "missing_txt_record", message: "No TXT" } } }]);
    expect(await verifyProjectDomain(vercel, "shop.crackastore.com")).toBe(false);
  });

  it("verify: another project owning the domain is 'taken'", async () => {
    mockFetch([{ status: 400, body: { error: { code: "existing_project_domain" } } }]);
    await expect(verifyProjectDomain(vercel, "shop.crackastore.com")).rejects.toBeInstanceOf(DomainTakenError);
  });

  it("picks the rank-1 recommended CNAME", async () => {
    mockFetch([{ status: 200, body: { recommendedCNAME: [{ rank: 2, value: "b.vercel-dns.com." }, { rank: 1, value: "A.vercel-dns-017.com." }] } }]);
    expect(await recommendedCname(vercel, "shop.crackastore.com")).toBe("a.vercel-dns-017.com");
  });
});

describe("hostinger", () => {
  it("adds a CNAME record with the relative name", async () => {
    const calls = mockFetch([{ status: 200 }]);
    await upsertCname(hostinger, "crackastore.com", "shop", "cname.vercel-dns.com");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: "https://developers.hostinger.com/api/dns/v1/zones/crackastore.com/records",
      body: { name: "shop", type: "CNAME", content: "cname.vercel-dns.com.", ttl: 300 },
      auth: "Bearer h-token",
    });
  });

  it("replaces the CNAME when adding is refused (e.g. a retry)", async () => {
    const calls = mockFetch([{ status: 422, body: { message: "exists" } }, { status: 200 }]);
    await upsertCname(hostinger, "crackastore.com", "shop", "cname.vercel-dns.com");
    expect(calls[1]).toMatchObject({
      method: "PUT",
      body: { overwrite: true, zone: [{ name: "shop", type: "CNAME", ttl: 300, records: [{ content: "cname.vercel-dns.com." }] }] },
    });
  });

  it("does not fall back on auth errors", async () => {
    const calls = mockFetch([{ status: 401, body: { message: "Unauthenticated" } }]);
    await expect(upsertCname(hostinger, "crackastore.com", "shop", "x.com")).rejects.toThrow("Unauthenticated");
    expect(calls).toHaveLength(1);
  });

  it("adds TXT values append-only and never overwrites", async () => {
    const calls = mockFetch([{ status: 200 }, { status: 422, body: { message: "exists" } }]);
    expect(await addTxtRecord(hostinger, "crackastore.com", "_vercel", "vc-domain-verify=a")).toBe(true);
    expect(await addTxtRecord(hostinger, "crackastore.com", "_vercel", "vc-domain-verify=a")).toBe(false);
    expect(calls.map((c) => c.method)).toEqual(["POST", "POST"]);
    expect(calls[0]!.body).toEqual({ name: "_vercel", type: "TXT", content: "vc-domain-verify=a", ttl: 300 });
  });

  it("deletes by name and type; missing is fine", async () => {
    const calls = mockFetch([{ status: 404 }]);
    await deleteCname(hostinger, "crackastore.com", "shop");
    expect(calls[0]).toMatchObject({ method: "DELETE", body: { filters: [{ name: "shop", type: "CNAME" }] } });
  });
});

describe("provision", () => {
  const both: ProvisionProviders = { vercel, hostinger, rootDomain: "crackastore.com" };

  it("only direct subdomains of the root get a label", () => {
    expect(labelFor("shop.crackastore.com", "crackastore.com")).toBe("shop");
    expect(() => labelFor("a.b.crackastore.com", "crackastore.com")).toThrow();
    expect(() => labelFor("shop.example.com", "crackastore.com")).toThrow();
  });

  it("is off without credentials", () => {
    expect(provisioningEnabled({ vercel: null, hostinger: null, rootDomain: "x.com" })).toBe(false);
    expect(provisioningEnabled(both)).toBe(true);
  });

  it("adds to Vercel, then points DNS at Vercel's recommended target", async () => {
    const calls = mockFetch([
      { status: 200, body: { verified: true } },
      { status: 200, body: { recommendedCNAME: [{ rank: 1, value: "abc.vercel-dns-017.com." }] } },
      { status: 200 },
    ]);
    await setUpSubdomain("shop.crackastore.com", both);
    expect(calls.map((c) => c.method)).toEqual(["POST", "GET", "POST"]);
    expect(calls[2]!.body).toMatchObject({ name: "shop", content: "abc.vercel-dns-017.com." });
  });

  const challenge = { type: "TXT", domain: "_vercel.crackastore.com", value: "vc-domain-verify=shop.crackastore.com,abc" };

  it("adds Vercel's TXT challenge at _vercel and verifies", async () => {
    const calls = mockFetch([
      { status: 200, body: { verified: false, verification: [challenge] } },
      { status: 200, body: { recommendedCNAME: [{ rank: 1, value: "abc.vercel-dns-017.com." }] } },
      { status: 200 }, // CNAME
      { status: 200 }, // TXT
      { status: 200, body: { verified: true } }, // verify
    ]);
    await setUpSubdomain("shop.crackastore.com", both);
    expect(calls[3]).toMatchObject({ method: "POST", body: { name: "_vercel", type: "TXT", content: challenge.value } });
    expect(calls[4]!.url).toContain("/domains/shop.crackastore.com/verify");
  });

  it("waits (not fails) while Vercel cannot see the TXT record yet", async () => {
    mockFetch([
      { status: 200, body: { verified: false, verification: [challenge] } },
      { status: 200, body: {} },
      { status: 200 },
      { status: 200 },
      { status: 400, body: { error: { code: "missing_txt_record" } } },
    ]);
    await expect(setUpSubdomain("shop.crackastore.com", both)).rejects.toBeInstanceOf(VerificationPending);
  });

  it("without Hostinger, says which TXT record to add", async () => {
    mockFetch([{ status: 200, body: { verified: false, verification: [challenge] } }, { status: 200, body: {} }]);
    await expect(setUpSubdomain("shop.crackastore.com", { ...both, hostinger: null })).rejects.toThrow(/TXT _vercel\.crackastore\.com = vc-domain-verify/);
  });

  it("marks waiting notes", () => {
    expect(isWaitingNote(`${WAITING}Vercel is checking`)).toBe(true);
    expect(isWaitingNote("Vercel could not add x")).toBe(false);
    expect(isWaitingNote(null)).toBe(false);
  });

  it("uses STORE_CNAME_TARGET when set and skips DNS if Vercel fails", async () => {
    const calls = mockFetch([{ status: 500 }]);
    await expect(setUpSubdomain("shop.crackastore.com", { ...both, cnameTarget: "custom.target.com" })).rejects.toThrow();
    expect(calls).toHaveLength(1);
  });
});
