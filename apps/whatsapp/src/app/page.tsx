import { appUrl } from "@crackastore/auth/urls";
import { redirect } from "next/navigation";

/** The WhatsApp settings live in the Store admin; this app is the gateway behind them. */
export default function Home() {
  redirect(`${appUrl("platform")}/admin/whatsapp`);
}
