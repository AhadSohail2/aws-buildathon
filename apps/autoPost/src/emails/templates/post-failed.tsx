import * as React from "react";
import { EmailLayout } from "../components/layout";
import { CtaButton, EmailHeading, Muted, Paragraph } from "../components/ui";

export interface PostFailedEmailProps {
  platform: string;
  reason?: string | null;
  retryUrl: string;
}

export function PostFailedEmail({ platform, reason, retryUrl }: PostFailedEmailProps) {
  return (
    <EmailLayout preview={`We couldn't publish your ${platform} post`}>
      <EmailHeading>We couldn&apos;t publish your post</EmailHeading>
      <Paragraph>
        Something went wrong while publishing your {platform} post. It&apos;s
        saved safely so you can retry.
      </Paragraph>
      {reason ? <Muted>Details: {reason}</Muted> : null}
      <CtaButton href={retryUrl} variant="neutral">
        Review &amp; retry
      </CtaButton>
    </EmailLayout>
  );
}

export default PostFailedEmail;
