import "server-only";

import { appUrl, requireAppContext, type AppContext } from "@crackastore/auth";

/**
 * Sign-in is shared with every app (@crackastore/auth). This app has no login
 * screen of its own: signed-out visitors go to the platform's sign-in and come
 * back here afterwards.
 */

/** This app's public URL (WHATSAPP_APP_URL; http://localhost:3001 in development). */
export const whatsappAppUrl = () => appUrl("whatsapp");

/** Signed-in merchant + active store for a page, or a redirect to sign in / create a store. */
export function requireWhatsAppContext(path = "/"): Promise<AppContext> {
  return requireAppContext(`${whatsappAppUrl()}${path}`);
}
