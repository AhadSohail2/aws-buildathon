import "server-only";

import { appUrl, requireAppContext, type AppContext } from "@crackastore/auth";

/**
 * Sign-in is shared with every app (@crackastore/auth). Signed-out visitors go
 * to the platform's sign-in and come back here afterwards.
 */

/** This app's public URL (SUPPLY_CHAIN_APP_URL; http://localhost:3002 in development). */
export const supplyChainAppUrl = () => appUrl("supplyChain");

/** Signed-in merchant + active store, or a redirect to sign in / create a store. Call inside <Suspense>. */
export function requireSupplyChainContext(path = "/"): Promise<AppContext> {
  return requireAppContext(`${supplyChainAppUrl()}${path}`);
}
