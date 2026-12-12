import { redirect } from "next/navigation";

/** Dispatch station is hidden from the admin for now. */
export default function DispatchPage() {
  redirect("/admin/orders");
}
