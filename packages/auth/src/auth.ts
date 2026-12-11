import "server-only";

import { prisma } from "@crackastore/db";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { emailLayout, sendEmail } from "./email";
import { trustedAppOrigins } from "./urls";

/**
 * Parent domain for the session cookie, e.g. ".crackastore.com", so apps on
 * sibling subdomains (app., whatsapp., supply.) share one sign-in. Leave unset
 * on localhost: there, cookies are already shared across ports.
 */
export const cookieDomain = process.env.AUTH_COOKIE_DOMAIN?.trim() || undefined;

const trustedOrigins = trustedAppOrigins();

/**
 * Merchant accounts, shared by every app. Users are global; which stores they
 * can manage comes from `memberships`. Customers never sign in — checkout is
 * guest COD.
 *
 * Every app builds this same instance (same secret, same database, same
 * BETTER_AUTH_URL), so any of them can read the session cookie. Only the
 * platform (apps/web) mounts the /api/auth routes and the sign-in screens.
 */
export const auth = betterAuth({
  appName: "CrackAStore",
  baseURL: process.env.BETTER_AUTH_URL,
  // The platform (www and bare) plus every other app, so their URLs are
  // accepted as post-sign-in callbacks.
  trustedOrigins: trustedOrigins.length > 0 ? trustedOrigins : undefined,
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma(), { provider: "postgresql" }),
  advanced: cookieDomain ? { crossSubDomainCookies: { enabled: true, domain: cookieDomain } } : undefined,
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    // No session until the email is confirmed. This also makes sign-up answer
    // the same way for new and existing emails, so it can't reveal accounts.
    requireEmailVerification: true,
    autoSignIn: false,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Reset your CrackAStore password",
        text: `Reset your password: ${url}\n\nIf you didn't ask for this, ignore this email.`,
        html: emailLayout({
          heading: "Reset your password",
          body: "Tap the button to choose a new password. The link expires in an hour. If you didn’t ask for this, you can ignore this email.",
          cta: { label: "Choose a new password", url },
        }),
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    // Signing in before confirming sends a fresh link.
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Confirm your email for CrackAStore",
        text: `Confirm your email: ${url}`,
        html: emailLayout({
          heading: `Welcome, ${user.name}`,
          body: "Confirm your email so we can send you order and payout alerts.",
          cta: { label: "Confirm email", url },
        }),
      });
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: { enabled: true, window: 60, max: 30 },
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
