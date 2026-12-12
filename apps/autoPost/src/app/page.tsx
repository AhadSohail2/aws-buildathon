import { redirect } from "next/navigation";

/** Social Sync has no marketing site; merchants land in the app. */
export default function Home() {
  redirect("/dashboard");
}
