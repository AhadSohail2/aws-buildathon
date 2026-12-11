import "server-only";

/**
 * The shared Better Auth instance lives in @crackastore/auth so every app
 * (platform, WhatsApp, supply chain…) reads the same session. This app is the
 * one that mounts /api/auth and the sign-in screens.
 */
export { auth, type Session } from "@crackastore/auth";
