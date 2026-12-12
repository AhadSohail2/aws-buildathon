import { trustedAppOrigins } from "@crackastore/auth";
import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm, LoginNotice } from "../auth-form";
import { KeepNextLink } from "../keep-next-link";
import { RedirectIfSignedIn } from "../signed-in-redirect";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return (
    <>
      <Suspense>
        <RedirectIfSignedIn searchParams={searchParams} />
      </Suspense>
      <h1 className="font-display text-hero font-semibold tracking-display-lg">Welcome back.</h1>
      <p className="mt-2 mb-8 text-md text-mute">Sign in to run your store.</p>
      <Suspense>
        <LoginNotice />
        <LoginForm appOrigins={trustedAppOrigins()} />
      </Suspense>
      <p className="mt-6 text-sm text-mute">
        New to CrackAStore?{" "}
        <KeepNextLink to="/signup" searchParams={searchParams}>
          Open a store
        </KeepNextLink>
      </p>
    </>
  );
}
