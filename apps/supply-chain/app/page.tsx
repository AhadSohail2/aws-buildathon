import { redirect } from "next/navigation";

/** Always redirects to /supply. */
export const instant = false;

export default function Home() {
  redirect("/supply");
}
