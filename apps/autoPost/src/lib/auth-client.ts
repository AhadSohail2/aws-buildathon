import { createAuthClient } from "better-auth/react";
import { appUrl } from "@crackastore/auth/urls";

/**
 * Browser client talks to the platform's /api/auth (the only app that mounts
 * Better Auth routes). The session cookie is shared on localhost (and via
 * AUTH_COOKIE_DOMAIN in production).
 */
export const authClient = createAuthClient({
  baseURL: appUrl("platform"),
});

export const {
  signOut,
  useSession,
  changeEmail,
  changePassword,
  deleteUser,
  updateUser,
} = authClient;
