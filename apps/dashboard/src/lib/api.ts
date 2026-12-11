import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ensureUserStore, type UserStore } from "@/lib/store";
import { EvolutionApiError } from "@/lib/evolution/types";

export async function requireUserStore(): Promise<
  { ok: true; data: UserStore } | { ok: false; response: NextResponse }
> {
  const session = await getSession();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  try {
    const data = await ensureUserStore(session.email);
    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      response: jsonError(error, 500),
    };
  }
}

export function jsonError(error: unknown, fallbackStatus = 400) {
  if (error instanceof EvolutionApiError) {
    return NextResponse.json(
      {
        error: error.message,
        details: error.body,
      },
      { status: error.status >= 400 && error.status < 600 ? error.status : 502 },
    );
  }

  const message = error instanceof Error ? error.message : "Unexpected error";
  const status =
    message.includes("not found") || message.includes("required")
      ? fallbackStatus
      : fallbackStatus;

  return NextResponse.json({ error: message }, { status });
}
