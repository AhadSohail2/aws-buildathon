import "server-only";

import { loadAppContext, type AppContext } from "@crackastore/auth";
import { NextResponse } from "next/server";
import { EvolutionApiError } from "@/lib/evolution/types";

/**
 * API routes: the signed-in merchant and their active store (shared session
 * with the platform), or a 401/403 JSON response.
 */
export async function requireTenant(): Promise<
  { ok: true; data: AppContext } | { ok: false; response: NextResponse }
> {
  try {
    const result = await loadAppContext();
    if (result.ok) return { ok: true, data: result.context };
    if (result.reason === "signed-out") {
      return {
        ok: false,
        response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
      };
    }
    return {
      ok: false,
      response: NextResponse.json(
        { error: "You have no store yet. Create one on the platform first." },
        { status: 403 },
      ),
    };
  } catch (error) {
    return { ok: false, response: jsonError(error, 500) };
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
  return NextResponse.json({ error: message }, { status: fallbackStatus });
}
