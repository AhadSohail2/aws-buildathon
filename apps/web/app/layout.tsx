import type { Metadata } from "next";
import { fontVariables } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CrackAStore", template: "%s · CrackAStore" },
  description: "Open a store at noon. Ship the first parcel by evening.",
  // Declared here (not app/favicon.ico) so a store's own icon replaces it instead of sitting beside it.
  icons: { icon: [{ url: "/favicon.ico", sizes: "48x48", type: "image/x-icon" }] },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" dir="ltr" className={`${fontVariables} h-full`}>
      <body className="min-h-full bg-paper text-ink">{children}</body>
    </html>
  );
}
