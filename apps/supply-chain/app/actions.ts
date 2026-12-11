"use server";

import { signOutEverywhere } from "@crackastore/auth";
import { supplyChainAppUrl } from "@/lib/auth";

/** One session for every app, so this signs out of the platform too. */
export async function logoutAction() {
  await signOutEverywhere(supplyChainAppUrl());
}
