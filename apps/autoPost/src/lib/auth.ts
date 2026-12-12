import "server-only";

import { auth as platformAuth, requireAppContext, type AppContext } from "@crackastore/auth";
import { socialAppUrl } from "@/lib/app-url";
import { db } from "@/lib/db";

/**
 * Sign-in is shared with every app (@crackastore/auth). Signed-out visitors go
 * to the platform's sign-in and come back here afterwards.
 *
 * After a valid platform session, we upsert a Social Sync user row so posts and
 * brand data can attach to the same Karobar user id.
 */
export const auth = {
  api: {
    getSession: async (opts: { headers: Headers }) => {
      const session = await platformAuth.api.getSession(opts);
      if (session?.user) {
        try {
          await db.user.upsert({
            where: { id: session.user.id },
            create: {
              id: session.user.id,
              email: session.user.email,
              name: session.user.name,
              emailVerified: session.user.emailVerified,
              image: session.user.image ?? null,
            },
            update: {
              email: session.user.email,
              name: session.user.name,
            },
          });
        } catch {
          // Schema not applied yet; API routes still handle missing tables.
        }
      }
      return session;
    },
  },
};

export function requireSocialContext(path = "/dashboard"): Promise<AppContext> {
  return requireAppContext(`${socialAppUrl()}${path}`);
}
