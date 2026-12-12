import { redirect } from "next/navigation";
import { platformLoginUrl } from "@/lib/app-url";

/** Sign-in lives only on the platform. Legacy /auth/* URLs land there. */
export default function AuthRedirect() {
  redirect(platformLoginUrl());
}
