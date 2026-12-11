import type { Metadata } from "next";
import Link from "next/link";
import { ForgotForm } from "../auth-form";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="font-display text-hero font-semibold tracking-display-lg">Forgot it?</h1>
      <p className="mt-2 mb-8 text-md text-mute">We’ll email you a link to choose a new password.</p>
      <ForgotForm />
      <p className="mt-6 text-sm">
        <Link href="/login" className="font-semibold text-green hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
