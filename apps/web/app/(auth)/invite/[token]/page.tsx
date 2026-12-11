import { ButtonLink } from "@crackastore/ui";
import type { Metadata } from "next";
import { Suspense } from "react";
import { checkInvite } from "@/lib/admin/team-actions";
import { getSession } from "@/lib/data/tenant";
import { AcceptInvite } from "./accept-button";

export const metadata: Metadata = { title: "Join a store" };

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <Suspense fallback={<div className="h-64" aria-busy />}>
      <Invite params={params} />
    </Suspense>
  );
}

async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [invite, session] = await Promise.all([checkInvite(token), getSession()]);
  const back = `/invite/${token}`;

  if (invite.state !== "ok") {
    const title = invite.state === "used" ? "Already accepted" : invite.state === "expired" ? "This invite has expired" : "This link doesn’t work";
    const body =
      invite.state === "used"
        ? `This invite to ${invite.storeName} was already used. Sign in to get to the store.`
        : invite.state === "expired"
          ? `Ask the owner of ${invite.storeName} to send a new invite.`
          : "Check you copied the whole link, or ask the store owner to send a new invite.";
    return (
      <>
        <h1 className="font-display text-hero font-semibold tracking-display-lg">{title}</h1>
        <p className="mt-2 mb-8 text-md text-mute">{body}</p>
        <ButtonLink href="/login" variant="secondary">
          Go to sign in
        </ButtonLink>
      </>
    );
  }

  const role = invite.role === "owner" ? "an owner" : "staff";
  return (
    <>
      <h1 className="font-display text-hero font-semibold tracking-display-lg">Join {invite.storeName}.</h1>
      <p className="mt-2 mb-8 text-md text-mute">
        {invite.invitedBy} invited <strong className="text-ink">{invite.email}</strong> to help run {invite.storeName} as {role}.
      </p>
      {!session ? (
        <div className="flex flex-col gap-3">
          <ButtonLink href={`/login?next=${encodeURIComponent(back)}`} size="lg" fullWidth>
            Sign in to accept
          </ButtonLink>
          <ButtonLink href={`/signup?email=${encodeURIComponent(invite.email)}&next=${encodeURIComponent(back)}`} variant="secondary" size="lg" fullWidth>
            New here? Create an account
          </ButtonLink>
        </div>
      ) : session.user.email.toLowerCase() !== invite.email ? (
        <p role="alert" className="rounded-row bg-gold-wash px-4 py-3 text-sm">
          You’re signed in as {session.user.email}. This invite is for {invite.email}. Sign out and sign in with that email to accept it.
        </p>
      ) : (
        <AcceptInvite token={token} storeName={invite.storeName} />
      )}
    </>
  );
}
