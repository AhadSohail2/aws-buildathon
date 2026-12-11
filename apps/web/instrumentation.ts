import type { Instrumentation } from "next";

const SAFE_HEADERS = ["host", "user-agent", "referer", "x-forwarded-for"];

/**
 * Server error tracking: one JSON line per error to stderr (picked up by the
 * host's log drain) and, when ERROR_WEBHOOK_URL is set, a POST to that hook
 * (Slack/Discord/any collector). Cookies and auth headers are never sent.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  const error = err instanceof Error ? err : new Error(String(err));
  const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : undefined;
  const headers = Object.fromEntries(Object.entries(request.headers).filter(([k]) => SAFE_HEADERS.includes(k.toLowerCase())));
  const report = {
    level: "error",
    at: new Date().toISOString(),
    message: error.message,
    digest,
    stack: error.stack?.split("\n").slice(0, 8).join("\n"),
    path: request.path,
    method: request.method,
    headers,
    route: context.routePath,
    routeType: context.routeType,
    renderSource: "renderSource" in context ? context.renderSource : undefined,
  };
  console.error(JSON.stringify(report));

  const hook = process.env.ERROR_WEBHOOK_URL;
  if (hook) {
    try {
      await fetch(hook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: `CrackAStore error on ${report.method} ${report.path}: ${report.message}`, ...report }),
        signal: AbortSignal.timeout(3000),
      });
    } catch {
      // Reporting must never take the request down.
    }
  }
};
