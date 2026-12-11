"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

/** Signed-in user and sign out. Switching stores lives in the store card at the top. */
export function AccountMenu({ user }: { user: { name: string; email: string } }) {
  const router = useRouter();

  return (
    <div className="flex items-center gap-2 px-1 text-sm">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-paper">{user.name}</span>
        <span className="block truncate text-xs text-paper/50">{user.email}</span>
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
        className="inline-flex size-8 items-center justify-center rounded-full text-paper/60 hover:bg-ink-2 hover:text-paper"
      >
        <LogOut aria-hidden className="size-4" />
      </button>
    </div>
  );
}
