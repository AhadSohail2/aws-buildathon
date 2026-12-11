import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetForm } from "../auth-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="font-display text-hero font-semibold tracking-display-lg">New password.</h1>
      <p className="mt-2 mb-8 text-md text-mute">Pick something you don’t use anywhere else.</p>
      <Suspense>
        <ResetForm />
      </Suspense>
    </>
  );
}
