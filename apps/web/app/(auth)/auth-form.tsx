"use client";

import { safeReturnTo } from "@crackastore/auth/urls";
import { Button, Checkbox, Field, cx } from "@crackastore/ui";
import { ArrowRight, Check, Eye, EyeOff, MailCheck, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { authClient } from "@/lib/auth-client";

/* ------------------------------------------------------------- helpers */

/**
 * Post-login destination: a same-site path, or an absolute URL on one of our
 * other apps (WhatsApp, …) when its origin is in `appOrigins`.
 */
function safeNext(next: string | null, appOrigins: readonly string[] = []): string {
  return safeReturnTo(next, appOrigins, "/admin");
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Friendly copy for Better Auth error codes. */
function authMessage(error: { code?: string; message?: string; status?: number } | null | undefined): string {
  switch (error?.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password don’t match an account.";
    case "EMAIL_NOT_VERIFIED":
      return "Confirm your email first. We’ve just sent you a new link.";
    case "INVALID_EMAIL":
      return "Enter a valid email address.";
    case "PASSWORD_TOO_SHORT":
      return "Use at least 8 characters.";
    case "PASSWORD_TOO_LONG":
      return "Use 128 characters or fewer.";
    case "INVALID_TOKEN":
    case "TOKEN_EXPIRED":
      return "This link has expired or was already used. Ask for a new one.";
  }
  if (error?.status === 429) return "Too many attempts. Wait a minute and try again.";
  return error?.message || "Something went wrong. Please try again.";
}

/** Password rules shown live on sign-up and reset. */
export function passwordChecks(pw: string) {
  return [
    { ok: pw.length >= 8, label: "At least 8 characters" },
    { ok: /[a-z]/i.test(pw) && /\d/.test(pw), label: "Letters and numbers" },
    { ok: pw.length > 0 && pw.length <= 128, label: "No more than 128 characters" },
  ];
}

function Alert({ children, tone = "red" }: { children: ReactNode; tone?: "red" | "green" }) {
  return (
    <div
      role={tone === "red" ? "alert" : "status"}
      className={cx("rounded-row px-4 py-3 text-sm", tone === "red" ? "bg-red-wash text-red" : "bg-green-soft text-green")}
    >
      {children}
    </div>
  );
}

function PasswordField({
  label,
  name,
  autoComplete,
  value,
  onChange,
  error,
  hint,
}: {
  label: string;
  name: string;
  autoComplete: "current-password" | "new-password";
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  return (
    <Field
      label={label}
      name={name}
      type={shown ? "text" : "password"}
      autoComplete={autoComplete}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      error={error}
      hint={hint}
      required
      maxLength={128}
      suffix={
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          className="rounded-full p-1 text-mute hover:text-ink"
        >
          {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </button>
      }
    />
  );
}

function Checklist({ password }: { password: string }) {
  return (
    <ul className="flex flex-col gap-1 text-xs" aria-label="Password requirements">
      {passwordChecks(password).map((c) => (
        <li key={c.label} className={cx("flex items-center gap-1.5", c.ok ? "text-green" : "text-mute")}>
          {c.ok ? <Check aria-hidden className="size-3.5" /> : <X aria-hidden className="size-3.5" />}
          {c.label}
          <span className="sr-only">{c.ok ? " (met)" : " (not met)"}</span>
        </li>
      ))}
    </ul>
  );
}

/** Resend a confirmation link (Better Auth answers the same whether or not the email exists). */
function ResendLink({ email, callbackURL }: { email: string; callbackURL: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  return (
    <button
      type="button"
      disabled={state === "sending" || !EMAIL.test(email)}
      onClick={async () => {
        setState("sending");
        await authClient.sendVerificationEmail({ email, callbackURL });
        setState("sent");
      }}
      className="font-semibold text-green underline-offset-2 hover:underline disabled:opacity-50"
    >
      {state === "sending" ? "Sending…" : state === "sent" ? "Sent. Check your inbox." : "Send the link again"}
    </button>
  );
}

/* ------------------------------------------------------------- sign in */

/** `appOrigins`: the other apps a signed-in user may be sent back to (from trustedAppOrigins()). */
export function LoginForm({ appOrigins = [] }: { appOrigins?: readonly string[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const linkError = params.get("error");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(linkError ? authMessage({ code: linkError.toUpperCase() }) : null);
  const [unverified, setUnverified] = useState(false);
  const [pending, setPending] = useState(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) return setError("Enter a valid email address.");
    if (!password) return setError("Enter your password.");
    setPending(true);
    setError(null);
    setUnverified(false);
    const { error } = await authClient.signIn.email({
      email: email.trim(),
      password,
      // Used by the confirmation email Better Auth sends if the address isn't verified yet.
      callbackURL: safeNext(params.get("next"), appOrigins),
    });
    setPending(false);
    if (error) {
      setUnverified(error.code === "EMAIL_NOT_VERIFIED");
      setPassword("");
      return setError(authMessage(error));
    }
    const target = safeNext(params.get("next"), appOrigins);
    // Another app is a different origin: a full page load, not client navigation.
    if (/^https?:\/\//.test(target)) return window.location.assign(target);
    router.replace(target);
    router.refresh();
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {error ? (
        <Alert>
          {error}
          {unverified ? (
            <span className="mt-1 block">
              Didn’t get it? <ResendLink email={email.trim()} callbackURL={safeNext(params.get("next"), appOrigins)} />
            </span>
          ) : null}
        </Alert>
      ) : null}
      <Field label="Email" name="email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <PasswordField label="Password" name="password" autoComplete="current-password" value={password} onChange={setPassword} />
      <Link href="/forgot-password" className="-mt-2 self-end text-sm text-green hover:underline">
        Forgot password?
      </Link>
      <Button type="submit" size="lg" fullWidth disabled={pending} iconEnd={<ArrowRight aria-hidden />} className="login-submit">
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

/* ------------------------------------------------------------- sign up */

export function SignupForm() {
  const params = useSearchParams();
  // Invites link here with ?email=…&next=/invite/…; otherwise new merchants set up a store.
  const nextPath = params.get("next");
  const [name, setName] = useState("");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<"name" | "email" | "password" | "confirm" | "terms" | "form", string>>>({});
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (name.trim().length < 2) next.name = "Enter your name.";
    if (!EMAIL.test(email.trim())) next.email = "Enter a valid email address.";
    if (!passwordChecks(password).every((c) => c.ok)) next.password = "Choose a password that meets the rules below.";
    if (confirm !== password) next.confirm = "Passwords don’t match.";
    if (!terms) next.terms = "Please accept the terms to continue.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setPending(true);
    const { error } = await authClient.signUp.email({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password,
      // Where the confirmation link lands: the invite, or the store setup step.
      callbackURL: nextPath ? safeNext(nextPath) : "/start",
    });
    setPending(false);
    if (error) return setErrors({ form: authMessage(error) });
    // Same screen for new and existing emails, so sign-up can't reveal who has an account.
    setSentTo(email.trim().toLowerCase());
  };

  if (sentTo) {
    return (
      <div className="flex flex-col gap-4" role="status">
        <span className="flex size-12 items-center justify-center rounded-full bg-green-soft text-green">
          <MailCheck aria-hidden className="size-6" />
        </span>
        <h2 className="font-display text-title font-semibold tracking-display">Check your inbox</h2>
        <p className="text-md text-mute">
          We sent a confirmation link to <strong className="text-ink">{sentTo}</strong>. Open it to finish setting up your store. The link
          works for 24 hours.
        </p>
        <p className="text-sm text-mute">
          Nothing there? Check spam, or <ResendLink email={sentTo} callbackURL="/start" />.
        </p>
        <button type="button" onClick={() => setSentTo(null)} className="self-start text-sm text-mute underline-offset-2 hover:text-ink hover:underline">
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {errors.form ? <Alert>{errors.form}</Alert> : null}
      <Field label="Your name" name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} required maxLength={80} />
      <Field label="Email" name="email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} required />
      <PasswordField
        label="Password"
        name="password"
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
        error={errors.password}
        hint={<Checklist password={password} />}
      />
      <PasswordField label="Confirm password" name="confirm" autoComplete="new-password" value={confirm} onChange={setConfirm} error={errors.confirm} />
      <div className="flex flex-col gap-1">
        <Checkbox
          checked={terms}
          onChange={(e) => setTerms(e.target.checked)}
          invalid={Boolean(errors.terms)}
          label={
            <span>
              I agree to the CrackAStore{" "}
              <Link href="/terms" className="underline underline-offset-2">
                terms of service
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="underline underline-offset-2">
                privacy policy
              </Link>
            </span>
          }
        />
        {errors.terms ? <p className="text-xs font-medium text-red">{errors.terms}</p> : null}
      </div>
      <Button type="submit" size="lg" fullWidth disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}

/* ------------------------------------------------------ forgot / reset */

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) return setError("Enter a valid email address.");
    setPending(true);
    setError(null);
    // Always report success so the form can't be used to discover accounts.
    await authClient.requestPasswordReset({ email: email.trim().toLowerCase(), redirectTo: "/reset-password" });
    setPending(false);
    setSent(true);
  };

  if (sent) return <Alert tone="green">If that email has an account, a reset link is on its way. It works for one hour.</Alert>;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {error ? <Alert>{error}</Alert> : null}
      <Field label="Email" name="email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <Button type="submit" size="lg" fullWidth disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}

export function ResetForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(
    params.get("error") ? authMessage({ code: "INVALID_TOKEN" }) : token ? null : "This reset link is missing its token. Ask for a new one.",
  );
  const [pending, setPending] = useState(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token) return;
    if (!passwordChecks(password).every((c) => c.ok)) return setError("Choose a password that meets the rules below.");
    if (confirm !== password) return setError("Passwords don’t match.");
    setPending(true);
    const { error } = await authClient.resetPassword({ newPassword: password, token });
    setPending(false);
    if (error) return setError(authMessage(error));
    router.replace("/login?reset=1");
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {error ? (
        <Alert>
          {error}{" "}
          {!token || params.get("error") ? (
            <Link href="/forgot-password" className="font-semibold underline">
              Get a new link
            </Link>
          ) : null}
        </Alert>
      ) : null}
      <PasswordField label="New password" name="password" autoComplete="new-password" value={password} onChange={setPassword} hint={<Checklist password={password} />} />
      <PasswordField label="Confirm new password" name="confirm" autoComplete="new-password" value={confirm} onChange={setConfirm} />
      <Button type="submit" size="lg" fullWidth disabled={pending || !token}>
        {pending ? "Saving…" : "Save new password"}
      </Button>
    </form>
  );
}

/** Notices shown above the sign-in form after other flows. */
export function LoginNotice() {
  const params = useSearchParams();
  if (params.get("reset")) {
    return (
      <div className="mb-4">
        <Alert tone="green">Password changed. Sign in with your new password.</Alert>
      </div>
    );
  }
  return null;
}
