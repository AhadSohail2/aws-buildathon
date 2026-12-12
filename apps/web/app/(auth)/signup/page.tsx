import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SignupForm } from "../auth-form";
import { RedirectIfSignedIn } from "../signed-in-redirect";

export const metadata: Metadata = { title: "Open a store" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = (await searchParams).next;
  const loginHref =
    typeof next === "string" && next ? `/login?next=${encodeURIComponent(next)}` : "/login";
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
        <Link href={loginHref} className="font-semibold text-green hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
