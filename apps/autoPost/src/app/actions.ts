"use server";

import { signOutEverywhere } from "@crackastore/auth";
import { socialAppUrl } from "@/lib/app-url";

/** One session for every app, so this signs out of the platform too. */
export async function logoutAction() {
  await signOutEverywhere(socialAppUrl());
}
