import { appUrl } from "@crackastore/auth";
import { Sidebar } from "@/components/sidebar";
import { requireWhatsAppContext } from "@/lib/auth";

export default async function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Verifies the shared session and picks the merchant's active store;
  // redirects to the platform to sign in or create a store otherwise.
  const { user, tenant } = await requireWhatsAppContext();

  return (
    <div className="min-h-screen lg:flex">
      <Sidebar
        storeName={tenant.name}
        userEmail={user.email}
        platformUrl={`${appUrl("platform")}/admin`}
      />
      <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
