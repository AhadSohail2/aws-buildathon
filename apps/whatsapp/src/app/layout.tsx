import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "WhatsApp gateway" };

/** This app has no pages of its own: only the Evolution webhook and /api/gateway. */
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
