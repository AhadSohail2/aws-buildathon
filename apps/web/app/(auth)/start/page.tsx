import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ROOT_DOMAIN } from "@/lib/config";
import { getSession } from "@/lib/data/tenant";
import { StartForm } from "./start-form";

export const metadata: Metadata = { title: "Name your store" };

export default function StartPage({ searchParams }: PageProps<"/start">) {
  return (
    <>
      <h1 className="font-display text-hero font-semibold tracking-display-lg">Name your store.</h1>
      <p className="mt-2 mb-8 text-md text-mute">You can change the name later. The address is yours for good.</p>
      <Suspense fallback={<div className="h-64" aria-busy />}>
        <Gate searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Gate({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getSession();
  if (!session) {
    // A failed email confirmation lands here with ?error=…; explain it on sign-in.
    const error = (await searchParams).error;
    redirect(error ? `/login?error=${encodeURIComponent(String(error))}` : "/login?next=/start");
  }
  return <StartForm rootDomain={ROOT_DOMAIN} />;
}
