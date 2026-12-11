import { notFound } from "next/navigation";

/** Any unknown store path shows the store's 404 inside its header and footer. */
export default function Missing() {
  notFound();
}
