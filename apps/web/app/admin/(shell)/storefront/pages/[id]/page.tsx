import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getAdminContext } from "@/lib/data/tenant";
import { PageForm } from "../page-form";

export const metadata: Metadata = { title: "Edit page" };

export default function EditPage({ params }: PageProps<"/admin/storefront/pages/[id]">) {
  return (
    <Suspense fallback={<div aria-busy className="h-96 animate-pulse rounded-card bg-sand" />}>
      <Edit params={params} />
    </Suspense>
  );
}

async function Edit({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tenant, repo } = await getAdminContext();
  const page = await repo.getContentPage(id);
  if (!page) notFound();
  return <PageForm page={page} storeHost={tenant.host} theme={tenant.theme} />;
}
