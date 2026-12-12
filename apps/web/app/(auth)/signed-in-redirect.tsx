import { safeReturnTo, trustedAppOrigins } from "@crackastore/auth";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/data/tenant";

type Params = { next?: string | string[]; fresh?: string | string[] };

/**
 * Signed-in merchants skip sign-in and sign-up. When another app sent them
 * here (?next=https://whatsapp…), they go back through /continue, which makes
 * sure that app can read the session. `?fresh=1` (that app still couldn't)
 * shows the form so they can sign in again. Render inside <Suspense>.
 */
export async function RedirectIfSignedIn({ searchParams }: { searchParams?: Promise<Params> }) {
  const params = (await searchParams) ?? {};
  if (params.fresh) return null;
  const session = await getSession();
  if (!session) return null;
  const next = typeof params.next === "string" ? params.next : null;
  const target = safeReturnTo(next, trustedAppOrigins(), "/admin");
  if (target.startsWith("/")) redirect(target);
  redirect(`/continue?next=${encodeURIComponent(target)}`);
}
