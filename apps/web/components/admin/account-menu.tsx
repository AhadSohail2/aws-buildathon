"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

/** Signed-in user and sign out. Switching stores lives in the store card at the top. */
export function AccountMenu({ user }: { user: { name: string; email: string } }) {
  const router = useRouter();

  return (
    <div className="flex items-center gap-2 rounded-row bg-paper px-3 py-2.5 text-sm">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-ink">{user.name}</span>
        <span className="block truncate text-xs text-mute">{user.email}</span>
      </span>
      <button
        type="button"
        aria-label="Sign out"
        title="Sign out"
        onClick={async () => {
          await authClient.signOut();
          router.push("/login");
          router.refresh();
        }}
        className="inline-flex size-8 items-center justify-center rounded-full text-mute transition hover:bg-brand-soft hover:text-ink"
      >
        <LogOut aria-hidden className="size-4" />
      </button>
    </div>
  );
}
