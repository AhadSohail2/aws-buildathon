import { redirect } from "next/navigation";

export default function DeliverySettingsRedirect() {
  redirect("/admin/settings/store");
}
