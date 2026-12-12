import type { Metadata } from "next";
import { fontVariables } from "./fonts";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";

export const metadata: Metadata = {
  title: {
    default: "Social Sync",
    template: "%s · Social Sync",
  },
  description: "Turn your Karobar catalogue into on-brand Instagram posts.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr" className={`${fontVariables} h-full`}>
      <body className="min-h-full bg-paper text-ink">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
