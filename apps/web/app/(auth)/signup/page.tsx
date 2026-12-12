import type { Metadata } from "next";
import { Suspense } from "react";
import { SignupForm } from "../auth-form";
import { KeepNextLink } from "../keep-next-link";
import { RedirectIfSignedIn } from "../signed-in-redirect";

export const metadata: Metadata = { title: "Open a store" };

export default function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return (
    <>
      <Suspense>
        <RedirectIfSignedIn searchParams={searchParams} />
      </Suspense>
      <h1 className="font-display text-hero font-semibold tracking-display-lg">Open your store.</h1>
      <p className="mt-2 mb-8 text-md text-mute">Free to start. Cash on delivery built in.</p>
      <Suspense fallback={<div className="h-96" aria-busy />}>
        <SignupForm />
      </Suspense>
      <p className="mt-6 text-sm text-mute">
        Already have an account?{" "}
        <KeepNextLink to="/login" searchParams={searchParams}>
          Sign in
        </KeepNextLink>
      </p>
    </>
  );
}
