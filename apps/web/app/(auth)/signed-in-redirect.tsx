import { safeReturnTo, trustedAppOrigins } from "@crackastore/auth";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/data/tenant";

/**
 * Signed-in merchants skip sign-in and sign-up. When another app sent them
 * here (?next=https://whatsapp…), they go straight back. Render inside <Suspense>.
 */
export async function RedirectIfSignedIn({ searchParams }: { searchParams?: Promise<{ next?: string | string[] }> }) {
  const session = await getSession();
  if (!session) return null;
  const next = (await searchParams)?.next;
  redirect(safeReturnTo(typeof next === "string" ? next : null, trustedAppOrigins(), "/admin"));
}
