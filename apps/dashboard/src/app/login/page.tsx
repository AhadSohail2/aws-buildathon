import { LoginForm } from "@/components/login-form";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[linear-gradient(160deg,#f4f6f8_0%,#e8eef2_45%,#dfe9e4_100%)] px-4">
      <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-[0_20px_50px_rgba(21,32,43,0.08)]">
        <div className="mb-8">
          <p
            className="text-3xl font-semibold tracking-tight text-[var(--ink)]"
            style={{ fontFamily: "var(--font-display), Georgia, serif" }}
          >
            Wapas
          </p>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Sign in to manage orders, products, and dispatch.
          </p>
        </div>
        <LoginForm />
        <p className="mt-6 text-xs text-[var(--muted)]">
          Phase 0 uses fake auth. Default credentials are in{" "}
          <code className="rounded bg-[var(--surface-hover)] px-1 py-0.5">
            .env.example
          </code>
          .
        </p>
      </div>
    </main>
  );
}
