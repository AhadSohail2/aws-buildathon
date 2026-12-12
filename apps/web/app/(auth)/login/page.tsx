import { trustedAppOrigins } from "@crackastore/auth";
import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm, LoginNotice } from "../auth-form";
import { KeepNextLink } from "../keep-next-link";
import { RedirectIfSignedIn } from "../signed-in-redirect";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return (
    <div className="login-form">
      <Suspense>
        <RedirectIfSignedIn searchParams={searchParams} />
      </Suspense>
      <div className="login-eyebrow text-brand">CrackAStore workspace</div>
      <h2>Sign in to see today’s orders.</h2>
      <p>Orders, dispatch and cash on delivery, in one place.</p>
      <Suspense>
        <LoginNotice />
        <LoginForm appOrigins={trustedAppOrigins()} />
      </Suspense>
      <p className="login-switch">
        New to CrackAStore?{" "}
        <KeepNextLink to="/signup" searchParams={searchParams}>
          Open a store
        </KeepNextLink>
      </p>
    </div>
  );
}
