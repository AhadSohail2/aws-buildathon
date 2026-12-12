import { redirect } from "next/navigation";

export default function TeamSettingsRedirect() {
  redirect("/admin/settings/store");
}
